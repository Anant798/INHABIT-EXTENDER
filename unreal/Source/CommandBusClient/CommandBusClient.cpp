#include "CommandBusClient.h"
#include "WebSocketsModule.h"
#include "HttpModule.h"
#include "Interfaces/IHttpResponse.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "LevelVariantSetsActor.h"
#include "EngineUtils.h"
#include "Modules/ModuleManager.h"
#include "Camera/CameraActor.h"
#include "Camera/PlayerCameraManager.h"
#include "Kismet/GameplayStatics.h"

IMPLEMENT_MODULE(FDefaultModuleImpl, CommandBusClient);

UCommandBusClient::UCommandBusClient()
{
	PrimaryComponentTick.bCanEverTick = true; // eases the camera towards the requested turn
}

void UCommandBusClient::BeginPlay()
{
	Super::BeginPlay();
	Connect();
	SyncInitialState();
}

void UCommandBusClient::EndPlay(const EEndPlayReason::Type EndPlayReason)
{
	if (Socket.IsValid() && Socket->IsConnected())
	{
		Socket->Close();
	}
	Super::EndPlay(EndPlayReason);
}

void UCommandBusClient::Connect()
{
	if (!FModuleManager::Get().IsModuleLoaded("WebSockets"))
	{
		FModuleManager::Get().LoadModule("WebSockets");
	}

	Socket = FWebSocketsModule::Get().CreateWebSocket(ServerUrl);

	Socket->OnConnected().AddLambda([]()
	{
		UE_LOG(LogTemp, Log, TEXT("[CommandBus] connected"));
	});
	// A failed connect (server not up yet) fires only OnConnectionError, never OnClosed: retry from both.
	auto Retry = [this]()
	{
		FTimerHandle Unused;
		if (UWorld* World = GetWorld())
		{
			World->GetTimerManager().SetTimer(Unused, this, &UCommandBusClient::Connect, 2.0f, false);
		}
	};
	Socket->OnConnectionError().AddLambda([Retry](const FString& Error)
	{
		UE_LOG(LogTemp, Warning, TEXT("[CommandBus] connection error: %s, retrying in 2s"), *Error);
		Retry();
	});
	Socket->OnClosed().AddLambda([Retry](int32, const FString&, bool)
	{
		UE_LOG(LogTemp, Warning, TEXT("[CommandBus] closed, retrying in 2s"));
		Retry();
	});
	Socket->OnMessage().AddUObject(this, &UCommandBusClient::OnMessage);

	Socket->Connect();
}

void UCommandBusClient::OnMessage(const FString& Message)
{
	TSharedPtr<FJsonObject> Json;
	TSharedRef<TJsonReader<>> Reader = TJsonReaderFactory<>::Create(Message);
	if (!FJsonSerializer::Deserialize(Reader, Json) || !Json.IsValid())
	{
		UE_LOG(LogTemp, Warning, TEXT("[CommandBus] bad JSON: %s"), *Message);
		return;
	}

	FString Type;
	Json->TryGetStringField(TEXT("type"), Type);

	if (Type == TEXT("set"))
	{
		FString Category, Value;
		if (Json->TryGetStringField(TEXT("category"), Category) && Json->TryGetStringField(TEXT("value"), Value))
		{
			ApplyCommand(Category, Value);
		}
	}
	else if (Type == TEXT("camera"))
	{
		ReadCamera(Json);
	}
	else if (Type == TEXT("head"))
	{
		double X = 0, Y = 0, Z = 0;
		if (Json->HasField(TEXT("lost")))
		{
			return; // out of the picture (standing up, say): keep the last view
		}
		Json->TryGetNumberField(TEXT("x"), X);
		Json->TryGetNumberField(TEXT("y"), Y);
		Json->TryGetNumberField(TEXT("z"), Z);
		auto Scale = [](double V) { return FMath::Clamp(static_cast<float>(V) * HeadGain, -HeadLimit, HeadLimit); };
		TargetHead = FVector(Scale(X), Scale(Y), Scale(Z));
	}
	else if (Type == TEXT("layout"))
	{
		const TSharedPtr<FJsonObject>* Layout;
		if (Json->TryGetObjectField(TEXT("layout"), Layout))
		{
			ReadLayout(*Layout);
		}
	}
	else if (Type == TEXT("moves"))
	{
		const TArray<TSharedPtr<FJsonValue>>* Moves;
		if (Json->TryGetArrayField(TEXT("moves"), Moves))
		{
			ApplyMoves(*Moves);
		}
	}
	else if (Type == TEXT("state"))
	{
		const TSharedPtr<FJsonObject>* Camera;
		if (Json->TryGetObjectField(TEXT("camera"), Camera))
		{
			ReadCamera(*Camera);
		}
		const TSharedPtr<FJsonObject>* Layout;
		if (Json->TryGetObjectField(TEXT("layout"), Layout))
		{
			ReadLayout(*Layout);
		}
		const TArray<TSharedPtr<FJsonValue>>* Moves;
		if (Json->TryGetArrayField(TEXT("moves"), Moves))
		{
			ApplyMoves(*Moves);
		}
		const TSharedPtr<FJsonObject>* StateObj;
		if (Json->TryGetObjectField(TEXT("state"), StateObj))
		{
			for (const auto& Pair : (*StateObj)->Values)
			{
				FString Value;
				if (Pair.Value->TryGetString(Value))
				{
					ApplyCommand(Pair.Key, Value);
				}
			}
		}
	}
}

void UCommandBusClient::ApplyCommand(const FString& Category, const FString& Value)
{
	ALevelVariantSetsActor* Actor = VariantSets.LoadSynchronous();
	if (!Actor && GetWorld())
	{
		TActorIterator<ALevelVariantSetsActor> It(GetWorld());
		Actor = It ? *It : nullptr;
		VariantSets = Actor;
	}
	if (!Actor)
	{
		UE_LOG(LogTemp, Warning, TEXT("[CommandBus] no VariantSets actor assigned, dropping %s=%s"), *Category, *Value);
		return;
	}
	// Category == the Variant Set's name, Value == the Variant's name inside it (see header comment).
	const bool bApplied = Actor->SwitchOnVariantByName(Category, Value);
	UE_LOG(LogTemp, Log, TEXT("[CommandBus] %s = %s (%s)"), *Category, *Value, bApplied ? TEXT("applied") : TEXT("no matching variant"));
}

void UCommandBusClient::ApplyMoves(const TArray<TSharedPtr<FJsonValue>>& Moves)
{
	UWorld* World = GetWorld();
	if (!World)
	{
		return;
	}
	if (ActorsByName.Num() == 0)
	{
		for (TActorIterator<AActor> It(World); It; ++It)
		{
			for (const FName& Tag : It->Tags)
			{
				ActorsByName.Add(Tag.ToString(), *It);
			}
			// Where it was built, without scale: the origin for the meshes (shapes baked in place, or squashed away),
			// its own spot for a light. A move is applied on top of this.
			BuiltPose.Add(*It, FTransform(It->GetActorRotation(), It->GetActorLocation()));
#if WITH_EDITOR
			if (!ActorsByName.Contains(It->GetActorLabel()))
			{
				ActorsByName.Add(It->GetActorLabel(), *It); // a level built before the tags: the editor's labels
			}
#endif
		}
	}
	int32 Placed = 0, Missing = 0;
	for (const TSharedPtr<FJsonValue>& Value : Moves)
	{
		const TSharedPtr<FJsonObject>* Move;
		const TArray<TSharedPtr<FJsonValue>>* Objects;
		if (!Value.IsValid() || !Value->TryGetObject(Move) || !(*Move)->TryGetArrayField(TEXT("objects"), Objects))
		{
			continue;
		}
		double X = 0, Y = 0, Z = 0, Yaw = 0, Sx = 1, Sy = 1, Sz = 1; // z, sz: wall blocks only
		(*Move)->TryGetNumberField(TEXT("z"), Z);
		(*Move)->TryGetNumberField(TEXT("sz"), Sz);
		(*Move)->TryGetNumberField(TEXT("x"), X);
		(*Move)->TryGetNumberField(TEXT("y"), Y);
		(*Move)->TryGetNumberField(TEXT("yaw"), Yaw);
		(*Move)->TryGetNumberField(TEXT("sx"), Sx);
		(*Move)->TryGetNumberField(TEXT("sy"), Sy);
		const FTransform Placement(FRotator(0.f, Yaw, 0.f), FVector(X, Y, Z), FVector(Sx, Sy, Sz)); // sy < 0: mirrored
		for (const TSharedPtr<FJsonValue>& Name : *Objects)
		{
			TWeakObjectPtr<AActor>* Actor = ActorsByName.Find(Name->AsString());
			if (Actor && Actor->IsValid())
			{
				const FTransform* Built = BuiltPose.Find(*Actor);
				(*Actor)->SetActorTransform(Built ? *Built * Placement : Placement); // built pose first, then the move
				++Placed;
			}
			else
			{
				++Missing;
			}
		}
	}
	UE_LOG(LogTemp, Log, TEXT("[CommandBus] moves: %d objects placed, %d not found"), Placed, Missing);
}

void UCommandBusClient::SyncInitialState()
{
	// Belt and braces: the WebSocket "state" message on connect already does this, but a
	// plain HTTP GET works even if the first WS message is missed during a slow connect.
	FString Host = ServerUrl;
	Host.ReplaceInline(TEXT("ws://"), TEXT("http://"));
	Host.ReplaceInline(TEXT("wss://"), TEXT("https://"));

	TSharedRef<IHttpRequest, ESPMode::ThreadSafe> Request = FHttpModule::Get().CreateRequest();
	Request->SetURL(Host + TEXT("/state"));
	Request->SetVerb(TEXT("GET"));
	Request->OnProcessRequestComplete().BindLambda(
		[this](FHttpRequestPtr, FHttpResponsePtr Response, bool bSuccess)
		{
			if (bSuccess && Response.IsValid() && Response->GetResponseCode() == 200)
			{
				OnMessage(FString::Printf(TEXT("{\"type\":\"state\",\"state\":%s}"), *Response->GetContentAsString()));
			}
		});
	Request->ProcessRequest();
}

void UCommandBusClient::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);

	// The camera stays where it was placed and only turns: yaw = its own yaw + the slider's angle.
	APlayerCameraManager* Manager = UGameplayStatics::GetPlayerCameraManager(this, 0);
	ACameraActor* Camera = Manager ? Cast<ACameraActor>(Manager->GetViewTarget()) : nullptr;
	if (!Camera)
	{
		return;
	}
	if (!BaseRotation.IsSet())
	{
		BaseRotation = Camera->GetActorRotation();
		BaseLocation = Camera->GetActorLocation();
	}
	if (CurrentOffset.Equals(TargetOffset, 0.1f) && CurrentHead.Equals(TargetHead, 0.05f) &&
		FMath::IsNearlyEqual(CurrentYaw, TargetYaw, 0.01f) && FMath::IsNearlyEqual(CurrentPitch, TargetPitch, 0.01f))
	{
		return;
	}
	CurrentOffset = FMath::VInterpTo(CurrentOffset, TargetOffset, DeltaTime, CameraTurnSpeed);
	CurrentHead = FMath::VInterpTo(CurrentHead, TargetHead, DeltaTime, 14.f); // quick: a head view that lags feels wrong
	CurrentYaw = FMath::FInterpTo(CurrentYaw, TargetYaw, DeltaTime, CameraTurnSpeed);
	CurrentPitch = FMath::FInterpTo(CurrentPitch, TargetPitch, DeltaTime, CameraTurnSpeed);
	// The head moves the camera along the view's own right / up / (level) forward, and the camera turns back to
	// the point it was looking at: the room seems to stay put behind the screen as the viewer moves.
	FRotator Look = BaseRotation.GetValue() + FRotator(CurrentPitch, CurrentYaw, 0.f);
	Look.Pitch = FMath::Clamp(Look.Pitch, -88.f, 88.f); // just short of straight up / down, where the view would flip
	const FRotationMatrix M(Look);
	const FVector Head = M.GetUnitAxis(EAxis::Y) * CurrentHead.X + FVector::UpVector * CurrentHead.Y +
		M.GetUnitAxis(EAxis::X).GetSafeNormal2D() * CurrentHead.Z;
	const float Focus = FMath::Max(FocusDistance - CurrentHead.Z, 50.f);
	const FRotator Back(-FMath::RadiansToDegrees(FMath::Atan2(CurrentHead.Y, Focus)), -FMath::RadiansToDegrees(FMath::Atan2(CurrentHead.X, Focus)), 0.f);
	FVector Eye = BaseLocation.GetValue() + CurrentOffset + Head;
	Eye.Z = FMath::Clamp(Eye.Z, EyeLowest, EyeHighest); // standing up or crouching: still inside the room
	Camera->SetActorLocationAndRotation(Eye, Look + Back);
}

// The 2D plan's layout; only its "camera" entry ({dx,dy}, plan mm, y north) is the camera's. Missing = back home.
// The plan keeps it inside the room; the clamp here only stops a bad message throwing the view far away.
void UCommandBusClient::ReadLayout(const TSharedPtr<FJsonObject>& Layout)
{
	double Dx = 0, Dy = 0;
	const TSharedPtr<FJsonObject>* Cam;
	if (Layout->TryGetObjectField(TEXT("camera"), Cam))
	{
		(*Cam)->TryGetNumberField(TEXT("dx"), Dx);
		(*Cam)->TryGetNumberField(TEXT("dy"), Dy);
	}
	TargetOffset = FVector(FMath::Clamp(Dx, -5000.0, 5000.0) / 10.0, -FMath::Clamp(Dy, -5000.0, 5000.0) / 10.0, 0.0);
}

// {"yaw":deg,"pitch":deg}, either may be missing. Same limits as the control server.
void UCommandBusClient::ReadCamera(const TSharedPtr<FJsonObject>& Camera)
{
	double Value;
	if (Camera->TryGetNumberField(TEXT("yaw"), Value))
	{
		// All the way round: 179 -> -179 is a 2-degree turn, not 358 back the other way.
		TargetYaw = CurrentYaw + FMath::FindDeltaAngleDegrees(CurrentYaw, static_cast<float>(Value));
	}
	if (Camera->TryGetNumberField(TEXT("pitch"), Value))
	{
		TargetPitch = FMath::Clamp(static_cast<float>(Value), -75.f, 100.f);
	}
}
