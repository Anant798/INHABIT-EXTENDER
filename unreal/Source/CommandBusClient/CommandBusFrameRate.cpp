#include "CommandBusFrameRate.h"
#include "Misc/Parse.h"

int32 FCommandBusFrameRate::FromCommandLine(const TCHAR* CommandLine)
{
	int32 Fps = Default;
	FParse::Value(CommandLine, TEXT("InhabitFps="), Fps);
	return FMath::Clamp(Fps, Min, Max);
}
