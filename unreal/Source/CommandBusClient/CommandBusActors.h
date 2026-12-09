// The level's actors by name: build_level.py tags each mesh actor and light with its name (labels are editor-only), and
// each actor's place as built. Indexed the first time it is asked; the moves and the running water both look up here.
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
	int32 Num() const { return ByName.Num(); }

private:
	void Index(UWorld* World);
	TMap<FString, TWeakObjectPtr<AActor>> ByName;
	TMap<TWeakObjectPtr<AActor>, FTransform> Built;
};
