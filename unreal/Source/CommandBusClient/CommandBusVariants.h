// Shows one option of an item ({"type":"set"}) by switching the level's Variant Sets: the category is a Variant Set's
// name and the value a Variant's name inside it (build_level.py makes them from the same catalogue).
#pragma once

#include "CoreMinimal.h"
#include "CommandBusMessages.h"

class ALevelVariantSetsActor;
class UWorld;

// VariantSets left empty: the level's first Variant Sets actor is found and remembered in it.
COMMANDBUSCLIENT_API void SwitchCommandBusVariant(UWorld* World, TSoftObjectPtr<ALevelVariantSetsActor>& VariantSets, const FCommandBusSet& Set);
