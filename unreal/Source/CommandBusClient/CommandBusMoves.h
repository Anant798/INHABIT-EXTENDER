// Places the objects moved on the 2D floor plan ({"type":"moves"}). Every mesh actor is built at the origin with its
// shape in place, so a move's placement is its whole transform; an unmoved object gets the identity back.
#pragma once

#include "CoreMinimal.h"
#include "CommandBusMessages.h"

class FCommandBusActors;
class UWorld;

// A move's transform: turn about the vertical, then stretch (sy < 0: mirrored), then place.
COMMANDBUSCLIENT_API FTransform CommandBusPlacement(const FCommandBusMove& Move);

class COMMANDBUSCLIENT_API FCommandBusMover
{
public:
	// Places every object named in Moves, on top of where it was built (and tells Actors), and logs how many were placed
	// and not found. A shower head's angle is lost: the caller aims the heads again.
	void Apply(UWorld* World, FCommandBusActors& Actors, const TArray<FCommandBusMove>& Moves);
};
