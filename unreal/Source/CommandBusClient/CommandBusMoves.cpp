#include "CommandBusMoves.h"
#include "CommandBusActors.h"
#include "GameFramework/Actor.h"

FTransform CommandBusPlacement(const FCommandBusMove& Move)
{
	return FTransform(FRotator(0.f, Move.Yaw, 0.f), FVector(Move.X, Move.Y, Move.Z), FVector(Move.Sx, Move.Sy, Move.Sz));
}

void FCommandBusMover::Apply(UWorld* World, FCommandBusActors& Actors, const TArray<FCommandBusMove>& Moves)
{
	if (!World)
	{
		return;
	}
	int32 Placed = 0, Missing = 0;
	for (const FCommandBusMove& Move : Moves)
	{
		const FTransform Placement = CommandBusPlacement(Move);
		for (const FString& Name : Move.Objects)
		{
			if (AActor* Actor = Actors.Find(World, Name))
			{
				const FTransform* Built = Actors.BuiltPose(Actor);
				const FTransform Pose = Built ? *Built * Placement : Placement; // built pose first, then the move
				Actors.Place(Actor, Pose);
				Actor->SetActorTransform(Pose);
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
