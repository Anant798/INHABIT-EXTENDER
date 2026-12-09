#include "CommandBusActors.h"
#include "EngineUtils.h"
#include "GameFramework/Actor.h"

void FCommandBusActors::Index(UWorld* World)
{
	if (!World || ByName.Num() > 0)
	{
		return;
	}
	for (TActorIterator<AActor> It(World); It; ++It)
	{
		for (const FName& Tag : It->Tags)
		{
			ByName.Add(Tag.ToString(), *It);
		}
		// Where it was built, without scale: the origin for the meshes (shapes baked in place, or squashed away),
		// its own spot for a light. A move is applied on top of this.
		Built.Add(*It, FTransform(It->GetActorRotation(), It->GetActorLocation()));
#if WITH_EDITOR
		if (!ByName.Contains(It->GetActorLabel()))
		{
			ByName.Add(It->GetActorLabel(), *It); // a level built before the tags: the editor's labels
		}
#endif
	}
}

AActor* FCommandBusActors::Find(UWorld* World, const FString& Name)
{
	Index(World);
	const TWeakObjectPtr<AActor>* Found = ByName.Find(Name);
	return Found ? Found->Get() : nullptr;
}

const FTransform* FCommandBusActors::BuiltPose(AActor* Actor) const
{
	return Built.Find(Actor);
}

FTransform FCommandBusActors::PlacedPose(AActor* Actor) const
{
	if (const FTransform* Put = Placed.Find(Actor))
	{
		return *Put;
	}
	if (const FTransform* Was = Built.Find(Actor))
	{
		return *Was;
	}
	return Actor ? Actor->GetActorTransform() : FTransform::Identity;
}
