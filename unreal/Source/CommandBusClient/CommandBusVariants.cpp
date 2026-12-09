#include "CommandBusVariants.h"
#include "EngineUtils.h"
#include "LevelVariantSetsActor.h"

void SwitchCommandBusVariant(UWorld* World, TSoftObjectPtr<ALevelVariantSetsActor>& VariantSets, const FCommandBusSet& Set)
{
	ALevelVariantSetsActor* Actor = VariantSets.LoadSynchronous();
	if (!Actor && World)
	{
		TActorIterator<ALevelVariantSetsActor> It(World);
		Actor = It ? *It : nullptr;
		VariantSets = Actor;
	}
	if (!Actor)
	{
		UE_LOG(LogTemp, Warning, TEXT("[CommandBus] no VariantSets actor assigned, dropping %s=%s"), *Set.Category, *Set.Value);
		return;
	}
	const bool bApplied = Actor->SwitchOnVariantByName(Set.Category, Set.Value);
	UE_LOG(LogTemp, Log, TEXT("[CommandBus] %s = %s (%s)"), *Set.Category, *Set.Value, bApplied ? TEXT("applied") : TEXT("no matching variant"));
}
