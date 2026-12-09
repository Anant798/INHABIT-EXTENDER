// The running water's timing (CommandBusWater): which baked frame shows when. Run headless with the other tests (see
// unreal/README.md, Test).
#include "CommandBusWater.h"
#include "Misc/AutomationTest.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	constexpr EAutomationTestFlags Flags = EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter;
	constexpr float Frame = 1.f / FCommandBusFlipbook::FramesPerSecond;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusWaterFramesTest, "Inhabit.CommandBus.Water.Frames", Flags)
bool FCommandBusWaterFramesTest::RunTest(const FString&)
{
	const FCommandBusFlipbook Shower = FCommandBusWater::Shower;
	const FString P = TEXT("SM_Water_A");
	TestEqual(TEXT("turned on: the first start frame"), Shower.Frame(P, 0.f), FString(TEXT("SM_Water_A_S00")));
	TestEqual(TEXT("the last start frame"), Shower.Frame(P, 23.5f * Frame), FString(TEXT("SM_Water_A_S23")));
	// Loop frame k is the water at k/30 s, so the loop picks up at the frame of the time it has been running.
	TestEqual(TEXT("after the start: the loop at 24/30 s"), Shower.Frame(P, 24.5f * Frame), FString(TEXT("SM_Water_A_L24")));
	TestEqual(TEXT("round the loop"), Shower.Frame(P, 60.5f * Frame), FString(TEXT("SM_Water_A_L00")));
	TestEqual(TEXT("the tap's frames"), FCommandBusWater::Tap.Frame(TEXT("SM_TapWater_B_C"), 7.5f * Frame), FString(TEXT("SM_TapWater_B_C_L07")));
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusWaterAdvanceTest, "Inhabit.CommandBus.Water.Advance", Flags)
bool FCommandBusWaterAdvanceTest::RunTest(const FString&)
{
	const FCommandBusFlipbook Tap = FCommandBusWater::Tap; // 6 start + 15 loop frames
	TestEqual(TEXT("time adds up"), Tap.Advance(0.1f, 0.05f), 0.15f, 1e-5f);
	// Past the end of the first loop it goes back one loop: the same frame, a small number.
	const float Wrapped = Tap.Advance(20.5f * Frame, Frame);
	TestEqual(TEXT("wrapped by one loop"), Wrapped, 6.5f * Frame, 1e-5f);
	TestEqual(TEXT("the same frame as without the wrap"), Tap.Frame(TEXT("T"), Wrapped), Tap.Frame(TEXT("T"), 21.5f * Frame));
	float Time = 0.f; // ten minutes at 30 fps: never back into the start, never far past it
	bool bStayed = true;
	for (int32 I = 0; I < 18000; ++I)
	{
		Time = Tap.Advance(Time, Frame);
		bStayed &= I < 6 || (Time >= 6 * Frame - 1e-4f && Time < 21 * Frame + 1e-4f);
	}
	TestTrue(TEXT("a long run stays inside the loop"), bStayed);
	return true;
}

#endif
