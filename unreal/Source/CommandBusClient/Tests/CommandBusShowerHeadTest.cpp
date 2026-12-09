// The shower head's angle (CommandBusShowerHead): where the head goes, and the limits. Run headless with the other tests
// (see unreal/README.md, Test).
#include "CommandBusShowerHead.h"
#include "Misc/AutomationTest.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	constexpr EAutomationTestFlags Flags = EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter;
	const FVector Pivot(230.0, -222.0, 199.2); // shower head A's arm tip
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusAimedHeadTest, "Inhabit.CommandBus.ShowerHead.Aimed", Flags)
bool FCommandBusAimedHeadTest::RunTest(const FString&)
{
	const FTransform Straight = CommandBusAimedHead(FTransform::Identity, Pivot, 0.0, 0.0);
	TestTrue(TEXT("straight: as placed"), Straight.Equals(FTransform::Identity, 1e-4));

	const FTransform Tilted = CommandBusAimedHead(FTransform::Identity, Pivot, 30.0, 0.0);
	TestTrue(TEXT("the arm tip stays where it is"), Tilted.TransformPosition(Pivot).Equals(Pivot, 1e-3));
	// The face 10 cm below the tip, tilted 30 degrees about X: it swings 5 cm towards +y (away from the wall), 8.66 down.
	TestTrue(TEXT("tilted up: the face swings out from the wall"),
		Tilted.TransformPosition(Pivot - FVector(0, 0, 10)).Equals(Pivot + FVector(0, 5.0, -8.660254), 1e-3));

	// Tilt first, then swivel: a point 10 cm along +y from the tip, tilted 0 and swivelled 30: turns about the vertical.
	const FTransform Swivelled = CommandBusAimedHead(FTransform::Identity, Pivot, 0.0, 30.0);
	TestTrue(TEXT("swivelled about the vertical"),
		Swivelled.TransformPosition(Pivot + FVector(0, 10, 0)).Equals(Pivot + FVector(-5.0, 8.660254, 0), 1e-3));

	// Moved on the plan: the angle about the tip as built, then the move.
	const FTransform Moved(FRotator::ZeroRotator, FVector(-30, 0, 0));
	const FTransform Both = CommandBusAimedHead(Moved, Pivot, 20.0, -10.0);
	TestTrue(TEXT("moved: the tip goes with the move"), Both.TransformPosition(Pivot).Equals(Pivot + FVector(-30, 0, 0), 1e-3));
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusShowerHeadSetTest, "Inhabit.CommandBus.ShowerHead.Set", Flags)
bool FCommandBusShowerHeadSetTest::RunTest(const FString&)
{
	FCommandBusShowerHead Head;
	TestEqual(TEXT("straight at first"), Head.Pitch() + Head.Yaw(), 0.0);
	FCommandBusAngle Angle;
	Angle.Pitch = 12.5;
	Head.Set(Angle);
	TestEqual(TEXT("pitch"), Head.Pitch(), 12.5);
	TestEqual(TEXT("yaw didn't come: stays"), Head.Yaw(), 0.0);
	FCommandBusAngle Far;
	Far.Yaw = -50.0;
	Head.Set(Far);
	TestEqual(TEXT("kept to the limit"), Head.Yaw(), -FCommandBusShowerHead::Limit);
	TestEqual(TEXT("pitch didn't come: stays"), Head.Pitch(), 12.5);
	return true;
}

#endif
