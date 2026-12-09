#include "CommandBusShowerHead.h"
#include "CommandBusActors.h"
#include "GameFramework/Actor.h"

namespace
{
	// Each head and the end of its arm, where it turns: measured in blender/room/room_shell.blend (Blender metres to
	// Unreal cm, y flipped), in the head's built space (every mesh is built at the origin with its shape in place).
	struct FHead
	{
		const TCHAR* Name;
		FVector Pivot;
	};
	const FHead Heads[] = {
		{TEXT("SM_Showerhead_A"), FVector(230.0, -222.0, 199.2)},
		{TEXT("SM_Showerhead_B"), FVector(230.0, -222.0, 184.2)},
		{TEXT("SM_Showerhead_C"), FVector(230.0, -206.2, 217.2)},
	};
}

FTransform CommandBusAimedHead(const FTransform& Placed, const FVector& Pivot, double Pitch, double Yaw)
{
	// Tilt about X, then swivel about Z, both through the pivot; then the placement.
	const FQuat Turn =
		FQuat(FVector::ZAxisVector, FMath::DegreesToRadians(Yaw)) * FQuat(FVector::XAxisVector, FMath::DegreesToRadians(Pitch));
	return FTransform(Turn, Pivot - Turn.RotateVector(Pivot)) * Placed;
}

void FCommandBusShowerHead::Set(const FCommandBusAngle& Angle)
{
	if (Angle.Pitch.IsSet())
	{
		HeadPitch = FMath::Clamp(Angle.Pitch.GetValue(), -Limit, Limit);
	}
	if (Angle.Yaw.IsSet())
	{
		HeadYaw = FMath::Clamp(Angle.Yaw.GetValue(), -Limit, Limit);
	}
}

void FCommandBusShowerHead::Aim(UWorld* World, FCommandBusActors& Actors) const
{
	if (!World)
	{
		return;
	}
	for (const FHead& Head : Heads)
	{
		if (AActor* Actor = Actors.Find(World, Head.Name))
		{
			Actor->SetActorTransform(CommandBusAimedHead(Actors.PlacedPose(Actor), Head.Pivot, HeadPitch, HeadYaw));
		}
	}
}
