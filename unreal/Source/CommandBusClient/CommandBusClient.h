// Connects to the control server (control-server/, protocol in docs/architecture/command-protocol.md, messages in
// schema/) and applies what it says: every {"type":"set"} to the level's Variant Sets, every {"type":"moves"} to the
// objects moved on the floor plan, water and tap to the running water, angle to the shower heads, tile to the walls, and
// camera, layout and head to the TV camera. Voice and the tablet page both send through the server; this component is the one place Unreal
// listens.
//   CommandBusConnection  the WebSocket (and the GET /state backup)
//   CommandBusMessages    parsing into structs that mirror schema/
//   CommandBusVariants, CommandBusMoves, CommandBusWater, CommandBusShowerHead, CommandBusWallTile, CommandBusView
//                         applying them
//   CommandBusActors      the level's actors by name and where they were placed, for the moves, the water and the heads
#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "GameFramework/Actor.h"
#include "CommandBusActors.h"
#include "CommandBusConnection.h"
#include "CommandBusMoves.h"
#include "CommandBusShowerHead.h"
#include "CommandBusView.h"
#include "CommandBusWallTile.h"
#include "CommandBusWater.h"
#include "CommandBusClient.generated.h"

class ALevelVariantSetsActor;
struct FCommandBusMessage;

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
	TUniquePtr<FCommandBusConnection> Connection;
	FCommandBusActors Actors;
	FCommandBusMover Mover;
	FCommandBusWater Water;
	FCommandBusShowerHead ShowerHead;
	FCommandBusWallTile WallTile;
	FCommandBusView View;
	TOptional<FRotator> BaseRotation; // the camera's pose as placed in the level
	TOptional<FVector> BaseLocation;

	void OnMessage(const FString& Message);
	void Apply(const FCommandBusMessage& Message);
	void Choose(const FCommandBusSet& Set);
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
