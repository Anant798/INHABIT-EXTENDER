// The TV camera's maths (CommandBusView). Run as CommandBusMessagesTest.cpp says.
#include "CommandBusView.h"
#include "Misc/AutomationTest.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	constexpr EAutomationTestFlags Flags = EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter;
	const FVector Spot(100, 200, 150); // where the camera was placed: eye height
	const FRotator Ahead(0, 0, 0); // looking along +X: right is +Y

	// Long enough at any speed used here for every value to reach its target.
	void Settle(FCommandBusView& View)
	{
		View.Step(1.f, 100.f);
	}

	FCommandBusCamera Turn(TOptional<double> Yaw, TOptional<double> Pitch)
	{
		FCommandBusCamera Camera;
		Camera.Yaw = Yaw;
		Camera.Pitch = Pitch;
		return Camera;
	}

	FCommandBusHead HeadAt(double X, double Y, double Z)
	{
		FCommandBusHead Head;
		Head.X = X;
		Head.Y = Y;
		Head.Z = Z;
		return Head;
	}
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusViewTurnTest, "Inhabit.CommandBus.View.Turn", Flags)
bool FCommandBusViewTurnTest::RunTest(const FString&)
{
	FCommandBusView View;
	TestTrue(TEXT("nothing asked: settled"), View.IsSettled());
	View.SetCamera(Turn(179.0, {}));
	TestFalse(TEXT("a turn to ease into"), View.IsSettled());
	Settle(View);
	TestTrue(TEXT("there"), View.IsSettled());
	View.SetCamera(Turn(-179.0, {}));
	Settle(View);
	FVector Eye;
	FRotator Look;
	View.Pose(Spot, Ahead, Eye, Look);
	TestEqual(TEXT("179 -> -179 is two degrees on, not 358 back"), Look.Yaw, 181.0, 1e-3);
	TestEqual(TEXT("turning doesn't move the eye"), Eye, Spot);

	View.SetCamera(Turn({}, 120.0));
	Settle(View);
	View.Pose(Spot, FRotator(-20, 0, 0), Eye, Look);
	TestEqual(TEXT("pitch kept to 100 as the server does"), Look.Pitch, 80.0, 1e-3);
	View.Pose(Spot, Ahead, Eye, Look);
	TestEqual(TEXT("never past 88: the view would flip"), Look.Pitch, 88.0, 1e-3);
	TestEqual(TEXT("yaw left alone by a pitch-only message"), Look.Yaw, 181.0, 1e-3);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusViewEaseTest, "Inhabit.CommandBus.View.Ease", Flags)
bool FCommandBusViewEaseTest::RunTest(const FString&)
{
	FCommandBusView View;
	View.SetCamera(Turn(30.0, {}));
	View.Step(1.f / 60, 6.f); // one frame at the default speed: a tenth of the way
	FVector Eye;
	FRotator Look;
	View.Pose(Spot, Ahead, Eye, Look);
	TestEqual(TEXT("a tenth of the way"), Look.Yaw, 3.0, 1e-3);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusViewLayoutTest, "Inhabit.CommandBus.View.Layout", Flags)
bool FCommandBusViewLayoutTest::RunTest(const FString&)
{
	FCommandBusView View;
	FCommandBusLayout Layout;
	Layout.CameraDx = 1000; // mm east
	Layout.CameraDy = 500; // mm north: Unreal's -Y
	View.SetLayout(Layout);
	Settle(View);
	FVector Eye;
	FRotator Look;
	View.Pose(Spot, Ahead, Eye, Look);
	TestEqual(TEXT("plan mm to Unreal cm, y flipped"), Eye, Spot + FVector(100, -50, 0));

	Layout.CameraDx = 90000; // a bad message
	View.SetLayout(Layout);
	Settle(View);
	View.Pose(Spot, Ahead, Eye, Look);
	TestEqual(TEXT("kept within 5 m"), Eye.X, Spot.X + 500.0);

	View.SetLayout(FCommandBusLayout());
	Settle(View);
	View.Pose(Spot, Ahead, Eye, Look);
	TestEqual(TEXT("no camera entry: back home"), Eye, Spot);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusViewHeadTest, "Inhabit.CommandBus.View.Head", Flags)
bool FCommandBusViewHeadTest::RunTest(const FString&)
{
	FCommandBusView View;
	View.SetHead(HeadAt(10, 0, 0)); // 10 cm right
	Settle(View);
	FVector Eye;
	FRotator Look;
	View.Pose(Spot, Ahead, Eye, Look);
	TestEqual(TEXT("moves HeadGain times as far, to the view's right"), Eye, Spot + FVector(0, 16, 0));
	TestTrue(TEXT("turns back towards what it was looking at"), Look.Yaw < 0);

	FCommandBusHead Lost;
	Lost.bLost = true;
	View.SetHead(Lost);
	TestTrue(TEXT("lost keeps the last view"), View.IsSettled());

	View.SetHead(HeadAt(-500, 0, 0));
	Settle(View);
	View.Pose(Spot, Ahead, Eye, Look);
	TestEqual(TEXT("at most 140 cm from its spot"), Eye.Y, Spot.Y - 140.0);

	View.SetHead(HeadAt(0, 80, 0)); // standing up: 128 cm higher would be 278
	Settle(View);
	View.Pose(Spot, Ahead, Eye, Look);
	TestEqual(TEXT("still under the ceiling"), Eye.Z, 260.0);
	TestTrue(TEXT("looks down"), Look.Pitch < 0);
	return true;
}

#endif
