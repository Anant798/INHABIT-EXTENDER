#include "CommandBusMoves.h"
#include "EngineUtils.h"
#include "GameFramework/Actor.h"

FTransform CommandBusPlacement(const FCommandBusMove& Move)
{
	return FTransform(FRotator(0.f, Move.Yaw, 0.f), FVector(Move.X, Move.Y, Move.Z), FVector(Move.Sx, Move.Sy, Move.Sz));
}

void FCommandBusMover::Apply(UWorld* World, const TArray<FCommandBusMove>& Moves)
{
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
	for (const FCommandBusMove& Move : Moves)
	{
		const FTransform Placement = CommandBusPlacement(Move);
		for (const FString& Name : Move.Objects)
		{
			TWeakObjectPtr<AActor>* Actor = ActorsByName.Find(Name);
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
