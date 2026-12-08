// Connects to the control server (control-server/, protocol in docs/architecture/command-protocol.md) and applies every {"type":"set",...}
// message to the level's Variant Sets, and every {"type":"moves",...} to the objects moved on the floor plan. Voice and the tablet page both send that same shape;
// this component is the one place Unreal listens.
#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "GameFramework/Actor.h"
#include "IWebSocket.h"
#include "CommandBusClient.generated.h"

class ALevelVariantSetsActor;

UCLASS(ClassGroup = (Inhabit), meta = (BlueprintSpawnableComponent))
class COMMANDBUSCLIENT_API UCommandBusClient : public UActorComponent
{
	GENERATED_BODY()

public:
	UCommandBusClient();

	// ws://host:port the command bus listens on. Change the host for the showroom PC's address.
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Inhabit|Command Bus")
	FString ServerUrl = TEXT("ws://localhost:8787");

	// The level's Variant Sets actor; left empty, the first one in the level is used. Each
	// command-bus "category" (tap, commode, ...) must match a Variant Set name in here exactly,
	// and each "value" (A, B, Grey, Warm, ...) a Variant name inside that set.
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Inhabit|Command Bus")
	TSoftObjectPtr<ALevelVariantSetsActor> VariantSets;

	// Look-around ({"type":"camera","yaw":deg,"pitch":deg}): how fast the view eases to the requested angle.
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Inhabit|Command Bus")
	float CameraTurnSpeed = 6.f;

protected:
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;
	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

private:
	TSharedPtr<IWebSocket> Socket;

	float TargetYaw = 0.f;
	float CurrentYaw = 0.f;
	float TargetPitch = 0.f;
	float CurrentPitch = 0.f;
	void ReadCamera(const TSharedPtr<FJsonObject>& Camera);
	TOptional<FRotator> BaseRotation; // the camera's rotation as placed in the level
	// The camera's spot, moved on the 2D plan: layout.camera {dx,dy} in plan mm (y north). Same height.
	FVector TargetOffset = FVector::ZeroVector; // Unreal cm
	FVector CurrentOffset = FVector::ZeroVector;
	TOptional<FVector> BaseLocation;
	void ReadLayout(const TSharedPtr<FJsonObject>& Layout);
	// Head tracking (the PC's webcam, {"type":"head","x","y","z"}: cm of real head movement): the camera moves
	// HeadGain times as far and turns to keep looking at a point FocusDistance ahead, so near things slide past
	// far ones; standing up raises it and it looks down. {"lost":true} (out of the picture) keeps the last view.
	FVector TargetHead = FVector::ZeroVector; // cm: right, up, forward
	FVector CurrentHead = FVector::ZeroVector;
	static constexpr float HeadGain = 1.6f; // 1 = a true window; more = a stronger effect
	static constexpr float HeadLimit = 140.f; // cm the camera may move from its spot, each way
	static constexpr float EyeLowest = 40.f; // cm above the floor
	static constexpr float EyeHighest = 260.f; // cm: under the ceiling
	static constexpr float FocusDistance = 250.f; // cm: about the far side of the room

	void Connect();
	void OnMessage(const FString& Message);
	// {"type":"moves","moves":[{"objects":[mesh names],"x","y" (cm),"yaw" (deg),"sx","sy" (<0 = mirrored), "z","sz" (wall blocks)}]}: where each object
	// stands after moves on the 2D floor plan. Every mesh actor is built at the origin with its shape in place,
	// so the placement is its whole transform; an unmoved object gets the identity back.
	void ApplyMoves(const TArray<TSharedPtr<FJsonValue>>& Moves);
	TMap<FString, TWeakObjectPtr<AActor>> ActorsByName; // by tag (build_level.py tags each mesh actor and light with its name)
	TMap<TWeakObjectPtr<AActor>, FTransform> BuiltPose; // each actor's place in the level as built (no scale)
	void ApplyCommand(const FString& Category, const FString& Value);
	void SyncInitialState();
};

// Drop one in the level and it listens; the build script (unreal/Scripts) places it.
UCLASS(ClassGroup = (Inhabit))
class COMMANDBUSCLIENT_API ACommandBusActor : public AActor
{
	GENERATED_BODY()

public:
	ACommandBusActor() { Client = CreateDefaultSubobject<UCommandBusClient>(TEXT("CommandBusClient")); }

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Inhabit|Command Bus")
	TObjectPtr<UCommandBusClient> Client;
};
