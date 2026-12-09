#include "CommandBusClient.h"
#include "CommandBusMessages.h"
#include "CommandBusVariants.h"
#include "Camera/CameraActor.h"
#include "Camera/PlayerCameraManager.h"
#include "Kismet/GameplayStatics.h"
#include "LevelVariantSetsActor.h"
#include "Modules/ModuleManager.h"

IMPLEMENT_MODULE(FDefaultModuleImpl, CommandBusClient);

UCommandBusClient::UCommandBusClient()
{
	PrimaryComponentTick.bCanEverTick = true; // eases the camera towards the requested turn
}

void UCommandBusClient::BeginPlay()
{
	Super::BeginPlay();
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
		SwitchCommandBusVariant(GetWorld(), VariantSets, Message.Set);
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
		Mover.Apply(GetWorld(), Message.Moves);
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
			Mover.Apply(GetWorld(), State.Moves.GetValue());
		}
		for (const FCommandBusSet& Choice : State.Choices)
		{
			SwitchCommandBusVariant(GetWorld(), VariantSets, Choice);
		}
		break;
	}
	default:
		break;
	}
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
