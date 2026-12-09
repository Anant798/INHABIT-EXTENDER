// The room's frame cap. Uncapped, the room drew ~70 frames a second at 99% GPU, so any other load on the PC made
// frames late, and late frames smear the ray-traced lighting and anti-aliasing (surfaces looked broken). Capped at 30
// (GPU ~66%). -InhabitFps=N on the command line changes it. The client sets it at BeginPlay, after the game's own
// settings have applied "unlimited" (they override t.MaxFPS on the command line).
#pragma once

#include "CoreMinimal.h"

struct COMMANDBUSCLIENT_API FCommandBusFrameRate
{
	static constexpr int32 Default = 30;
	static constexpr int32 Min = 10;
	static constexpr int32 Max = 120;

	// The cap for this command line: -InhabitFps=N kept within Min..Max, else Default.
	static int32 FromCommandLine(const TCHAR* CommandLine);
};
