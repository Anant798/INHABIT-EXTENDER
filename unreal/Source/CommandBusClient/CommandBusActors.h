// The level's actors by name: build_level.py tags each mesh actor and light with its name (labels are editor-only),
// each actor's place as built, and where a move on the plan put it. Indexed the first time it is asked; the moves, the
// running water and the shower head all look up here.
#pragma once

#include "CoreMinimal.h"

class AActor;
class UWorld;

class COMMANDBUSCLIENT_API FCommandBusActors
{
public:
	// The actor tagged Name, or null.
	AActor* Find(UWorld* World, const FString& Name);
	// Where the actor was built, without scale (the origin for the meshes, its own spot for a light); null if unknown.
	const FTransform* BuiltPose(AActor* Actor) const;
	// Where a move on the plan put the actor: kept so the shower head's angle can be applied on top of it.
	void Place(AActor* Actor, const FTransform& Pose) { Placed.Add(Actor, Pose); }
	// Where the actor stands before any angle: as last placed, else as built, else where it is now.
	FTransform PlacedPose(AActor* Actor) const;
	int32 Num() const { return ByName.Num(); }

private:
	void Index(UWorld* World);
	TMap<FString, TWeakObjectPtr<AActor>> ByName;
	TMap<TWeakObjectPtr<AActor>, FTransform> Built;
	TMap<TWeakObjectPtr<AActor>, FTransform> Placed;
};
