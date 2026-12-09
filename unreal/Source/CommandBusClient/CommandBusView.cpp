#include "CommandBusView.h"

void FCommandBusView::SetCamera(const FCommandBusCamera& Camera)
{
	if (Camera.Yaw.IsSet())
	{
		// All the way round: 179 -> -179 is a 2-degree turn, not 358 back the other way.
		TargetYaw = CurrentYaw + FMath::FindDeltaAngleDegrees(CurrentYaw, static_cast<float>(Camera.Yaw.GetValue()));
	}
	if (Camera.Pitch.IsSet())
	{
		TargetPitch = FMath::Clamp(static_cast<float>(Camera.Pitch.GetValue()), PitchMin, PitchMax);
	}
}

void FCommandBusView::SetLayout(const FCommandBusLayout& Layout)
{
	TargetOffset = FVector(FMath::Clamp(Layout.CameraDx, -PlanLimit, PlanLimit) / 10.0,
		-FMath::Clamp(Layout.CameraDy, -PlanLimit, PlanLimit) / 10.0, 0.0);
}

void FCommandBusView::SetHead(const FCommandBusHead& Head)
{
	if (Head.bLost)
	{
		return;
	}
	auto Scale = [](double V) { return FMath::Clamp(static_cast<float>(V) * HeadGain, -HeadLimit, HeadLimit); };
	TargetHead = FVector(Scale(Head.X), Scale(Head.Y), Scale(Head.Z));
}

bool FCommandBusView::IsSettled() const
{
	return CurrentOffset.Equals(TargetOffset, 0.1f) && CurrentHead.Equals(TargetHead, 0.05f) &&
		FMath::IsNearlyEqual(CurrentYaw, TargetYaw, 0.01f) && FMath::IsNearlyEqual(CurrentPitch, TargetPitch, 0.01f);
}

void FCommandBusView::Step(float DeltaTime, float TurnSpeed)
{
	CurrentOffset = FMath::VInterpTo(CurrentOffset, TargetOffset, DeltaTime, TurnSpeed);
	CurrentHead = FMath::VInterpTo(CurrentHead, TargetHead, DeltaTime, HeadSpeed);
	CurrentYaw = FMath::FInterpTo(CurrentYaw, TargetYaw, DeltaTime, TurnSpeed);
	CurrentPitch = FMath::FInterpTo(CurrentPitch, TargetPitch, DeltaTime, TurnSpeed);
}

void FCommandBusView::Pose(const FVector& BaseLocation, const FRotator& BaseRotation, FVector& OutEye, FRotator& OutLook) const
{
	// The head moves the camera along the view's own right / up / (level) forward, and the camera turns back to
	// the point it was looking at: the room seems to stay put behind the screen as the viewer moves.
	FRotator Look = BaseRotation + FRotator(CurrentPitch, CurrentYaw, 0.f);
	Look.Pitch = FMath::Clamp(Look.Pitch, -88.f, 88.f); // just short of straight up / down, where the view would flip
	const FRotationMatrix M(Look);
	const FVector Head = M.GetUnitAxis(EAxis::Y) * CurrentHead.X + FVector::UpVector * CurrentHead.Y +
		M.GetUnitAxis(EAxis::X).GetSafeNormal2D() * CurrentHead.Z;
	const float Focus = FMath::Max(FocusDistance - CurrentHead.Z, 50.f);
	const FRotator Back(-FMath::RadiansToDegrees(FMath::Atan2(CurrentHead.Y, Focus)), -FMath::RadiansToDegrees(FMath::Atan2(CurrentHead.X, Focus)), 0.f);
	FVector Eye = BaseLocation + CurrentOffset + Head;
	Eye.Z = FMath::Clamp(Eye.Z, EyeLowest, EyeHighest); // standing up or crouching: still inside the room
	OutEye = Eye;
	OutLook = Look + Back;
}
