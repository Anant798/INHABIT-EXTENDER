#include "CommandBusClient.h"
#include "CommandBusFrameRate.h"
#include "CommandBusMessages.h"
#include "CommandBusVariants.h"
#include "Camera/CameraActor.h"
#include "Camera/PlayerCameraManager.h"
#include "Engine/Engine.h"
#include "Kismet/GameplayStatics.h"
#include "LevelVariantSetsActor.h"
#include "Misc/CommandLine.h"
#include "Modules/ModuleManager.h"

IMPLEMENT_MODULE(FDefaultModuleImpl, CommandBusClient);

UCommandBusClient::UCommandBusClient()
{
	PrimaryComponentTick.bCanEverTick = true; // eases the camera, plays the running water
}

void UCommandBusClient::BeginPlay()
{
	Super::BeginPlay();
	if (GEngine)
	{
		GEngine->SetMaxFPS(static_cast<float>(FCommandBusFrameRate::FromCommandLine(FCommandLine::Get())));
	}
	Connection = MakeUnique<FCommandBusConnection>(*this, ServerUrl, [this](const FString& Message) { OnMessage(Message); });
	Connection->Connect();
	Connection->FetchState();
}

void UCommandBusClient::EndPlay(const EEndPlayReason::Type EndPlayReason)
{
	if (Connection)
	{
		Connection->Close();
	}
	Super::EndPlay(EndPlayReason);
}

void UCommandBusClient::OnMessage(const FString& Message)
{
	const FCommandBusMessage Parsed = ParseCommandBusMessage(Message);
	if (Parsed.Type == ECommandBusMessageType::BadJson)
	{
		UE_LOG(LogTemp, Warning, TEXT("[CommandBus] bad JSON: %s"), *Message);
		return;
	}
	Apply(Parsed);
}

void UCommandBusClient::Apply(const FCommandBusMessage& Message)
{
	switch (Message.Type)
	{
	case ECommandBusMessageType::Set:
		Choose(Message.Set);
		break;
	case ECommandBusMessageType::Camera:
		View.SetCamera(Message.Camera);
		break;
	case ECommandBusMessageType::Head:
		View.SetHead(Message.Head);
		break;
	case ECommandBusMessageType::Layout:
		View.SetLayout(Message.Layout);
		break;
	case ECommandBusMessageType::Moves:
		Mover.Apply(GetWorld(), Actors, Message.Moves);
		ShowerHead.Aim(GetWorld(), Actors); // a moved head keeps its angle
		break;
	case ECommandBusMessageType::Water:
		Water.SetShower(Message.bOn);
		break;
	case ECommandBusMessageType::Tap:
		Water.SetTap(Message.bOn);
		break;
	case ECommandBusMessageType::Angle:
		ShowerHead.Set(Message.Angle);
		ShowerHead.Aim(GetWorld(), Actors);
		break;
	case ECommandBusMessageType::Tile:
		WallTile.Set(*this, Actors, VariantSets, ServerUrl, Message.Tile);
		break;
	case ECommandBusMessageType::State:
	{
		const FCommandBusState& State = Message.State;
		if (State.Camera.IsSet())
		{
			View.SetCamera(State.Camera.GetValue());
		}
		if (State.Layout.IsSet())
		{
			View.SetLayout(State.Layout.GetValue());
		}
		if (State.Moves.IsSet())
		{
			Mover.Apply(GetWorld(), Actors, State.Moves.GetValue());
		}
		if (State.Angle.IsSet())
		{
			ShowerHead.Set(State.Angle.GetValue());
		}
		if (State.Moves.IsSet() || State.Angle.IsSet())
		{
			ShowerHead.Aim(GetWorld(), Actors);
		}
		if (State.Water.IsSet())
		{
			Water.SetShower(State.Water.GetValue());
		}
		if (State.Tap.IsSet())
		{
			Water.SetTap(State.Tap.GetValue());
		}
		for (const FCommandBusSet& Choice : State.Choices)
		{
			Choose(Choice);
		}
		if (State.Tile.IsSet())
		{
			WallTile.Set(*this, Actors, VariantSets, ServerUrl, State.Tile.GetValue()); // after the catalogue tile, over it
		}
		break;
	}
	default:
		break;
	}
}

// An option shown in the room: its Variant Set switched, and the water told (it follows the shower head, tap and basin),
// and the custom tile (the catalogue tile it gives the walls back).
void UCommandBusClient::Choose(const FCommandBusSet& Set)
{
	SwitchCommandBusVariant(GetWorld(), VariantSets, Set);
	Water.Choose(Set);
	WallTile.Choose(Set);
}

void UCommandBusClient::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
	Water.Tick(GetWorld(), Actors, DeltaTime);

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
	if (View.IsSettled())
	{
		return;
	}
	View.Step(DeltaTime, CameraTurnSpeed);
	FVector Eye;
	FRotator Look;
	View.Pose(BaseLocation.GetValue(), BaseRotation.GetValue(), Eye, Look);
	Camera->SetActorLocationAndRotation(Eye, Look);
}
