// Where the TV camera looks from and to: its placed pose, turned by the look-around sliders (camera), moved on the 2D
// plan (layout's camera entry) and by the viewer's head (head tracking), each eased towards its target every frame.
// Plain maths, no engine objects: UCommandBusClient reads the camera's placed pose and applies the result.
#pragma once

#include "CoreMinimal.h"
#include "CommandBusMessages.h"

class COMMANDBUSCLIENT_API FCommandBusView
{
public:
	// {"yaw","pitch"}, either may be missing. Same limits as the control server.
	void SetCamera(const FCommandBusCamera& Camera);
	// The camera's spot, moved on the 2D plan: layout.camera {dx,dy} in plan mm (y north). Same height.
	void SetLayout(const FCommandBusLayout& Layout);
	// cm of real head movement: the camera moves HeadGain times as far and turns to keep looking at a point
	// FocusDistance ahead, so near things slide past far ones; standing up raises it and it looks down. Lost (out of
	// the picture, standing up say) keeps the last view.
	void SetHead(const FCommandBusHead& Head);

	// Nothing left to ease: the camera can be left alone this frame.
	bool IsSettled() const;
	// Eases every value towards its target; TurnSpeed for the look-around and the plan moves.
	void Step(float DeltaTime, float TurnSpeed);
	// The camera's location and rotation now, from where it was placed in the level.
	void Pose(const FVector& BaseLocation, const FRotator& BaseRotation, FVector& OutEye, FRotator& OutLook) const;

	static constexpr float HeadGain = 1.6f; // 1 = a true window; more = a stronger effect
	static constexpr float HeadLimit = 140.f; // cm the camera may move from its spot, each way
	static constexpr float HeadSpeed = 14.f; // quick: a head view that lags feels wrong
	static constexpr float EyeLowest = 40.f; // cm above the floor
	static constexpr float EyeHighest = 260.f; // cm: under the ceiling
	static constexpr float FocusDistance = 250.f; // cm: about the far side of the room
	static constexpr float PitchMin = -75.f; // degrees, as the control server keeps it
	static constexpr float PitchMax = 100.f;
	static constexpr double PlanLimit = 5000.0; // mm: the plan keeps the spot inside the room; this only stops a bad
												// message throwing the view far away

private:
	float TargetYaw = 0.f;
	float CurrentYaw = 0.f;
	float TargetPitch = 0.f;
	float CurrentPitch = 0.f;
	FVector TargetOffset = FVector::ZeroVector; // Unreal cm
	FVector CurrentOffset = FVector::ZeroVector;
	FVector TargetHead = FVector::ZeroVector; // cm: right, up, forward
	FVector CurrentHead = FVector::ZeroVector;
};
