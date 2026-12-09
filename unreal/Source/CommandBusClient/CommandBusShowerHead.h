// The shower head's angle ({"type":"angle","pitch":deg,"yaw":deg}): each head turns about the end of its arm, tilt
// first (about the wall's own axis, X), then swivel (about the vertical), and then goes where a move on the plan put
// it. The running water stands where its head stands (CommandBusWater), so it turns with it. Known limit: the baked
// floor splash turns with the spray, so near the limits it floats or sinks a little.
#pragma once

#include "CoreMinimal.h"
#include "CommandBusMessages.h"

class FCommandBusActors;
class UWorld;

// The head's whole transform: turned by Pitch and Yaw (degrees) about Pivot (cm, where the head was built), then
// Placed.
COMMANDBUSCLIENT_API FTransform CommandBusAimedHead(
	const FTransform& Placed, const FVector& Pivot, double Pitch, double Yaw);

class COMMANDBUSCLIENT_API FCommandBusShowerHead
{
public:
	// How far either angle goes, as the server keeps it (control-server/src/fixtures/angle.ts).
	static constexpr double Limit = 30.0;

	// Takes the angles that came (each kept to +-Limit); an angle that didn't come stays as it was.
	void Set(const FCommandBusAngle& Angle);
	double Pitch() const { return HeadPitch; }
	double Yaw() const { return HeadYaw; }
	// Puts every shower head where it was placed, turned by the angle now. Called after an angle and after moves.
	void Aim(UWorld* World, FCommandBusActors& Actors) const;

private:
	double HeadPitch = 0.0;
	double HeadYaw = 0.0;
};
