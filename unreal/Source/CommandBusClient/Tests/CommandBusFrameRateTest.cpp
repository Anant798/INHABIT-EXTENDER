// The room's frame cap (CommandBusFrameRate) from the command line. Run headless with the other tests (see
// unreal/README.md, Test).
#include "CommandBusFrameRate.h"
#include "Misc/AutomationTest.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	constexpr EAutomationTestFlags Flags = EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCommandBusFrameRateTest, "Inhabit.CommandBus.FrameRate", Flags)
bool FCommandBusFrameRateTest::RunTest(const FString&)
{
	TestEqual(TEXT("no switch: 30"), FCommandBusFrameRate::FromCommandLine(TEXT("-RenderOffscreen -ResX=1920")), 30);
	TestEqual(TEXT("-InhabitFps=60"), FCommandBusFrameRate::FromCommandLine(TEXT("-nosplash -InhabitFps=60 -unattended")), 60);
	TestEqual(TEXT("too low: 10"), FCommandBusFrameRate::FromCommandLine(TEXT("-InhabitFps=2")), 10);
	TestEqual(TEXT("too high: 120"), FCommandBusFrameRate::FromCommandLine(TEXT("-InhabitFps=500")), 120);
	TestEqual(TEXT("not a number reads as 0, so the lowest"), FCommandBusFrameRate::FromCommandLine(TEXT("-InhabitFps=fast")), 10);
	return true;
}

#endif
