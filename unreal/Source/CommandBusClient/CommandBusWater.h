// Running water ({"type":"water","on"} the shower, {"type":"tap","on"} the basin tap): baked frames from
// blender/bake_water.py, placed in the level hidden by build_level.py (inhabit_level/water.py), each named
// <prefix>_S00.. (the water starting) then <prefix>_L00.. (a seamless loop). One always-visible actor per water shows
// one frame at a time, 30 a second, by taking that frame's mesh, and stands where the fitting it comes from stands (the
// frames are built in place at the origin, so a fitting moved on the plan takes its water with it).
//   Shower: SM_Water_<showerhead>, 24 + 60 frames (with the water collecting on the tray), following SM_Showerhead_<x>.
//   Tap: SM_TapWater_<tap>_<washbasin>, 6 + 15 frames, following SM_Tap_<x>.
// A flush ({"type":"flush"}) shows nothing: the commodes' lids are closed, so the TV page only plays its sound.
#pragma once

#include "CoreMinimal.h"
#include "CommandBusMessages.h"

class AActor;
class AStaticMeshActor;
class FCommandBusActors;
class UWorld;

// One baked water: how many start frames, how many loop frames, at FramesPerSecond.
struct FCommandBusFlipbook
{
	static constexpr float FramesPerSecond = 30.f;
	int32 StartFrames = 0;
	int32 LoopFrames = 1;

	// Seconds since it was turned on, after DeltaTime more: once past the start it wraps by one loop, so the frame is
	// the same and the number stays small.
	float Advance(float Time, float DeltaTime) const;
	// The frame's name at Time: <Prefix>_S<k> while starting, then <Prefix>_L<k mod loop>. Loop frame k is the water at
	// k/30 s (mod the loop), and the start agrees with it by its end, so the loop picks up from the start without a jump.
	FString Frame(const FString& Prefix, float Time) const;
};

class COMMANDBUSCLIENT_API FCommandBusWater
{
public:
	static constexpr FCommandBusFlipbook Shower{24, 60};
	static constexpr FCommandBusFlipbook Tap{6, 15};

	void SetShower(bool bOn) { Switch(ShowerPlay, bOn); }
	void SetTap(bool bOn) { Switch(TapPlay, bOn); }
	// The option now in the room for an item: the water follows the shower head, the tap and the basin.
	void Choose(const FCommandBusSet& Choice) { Chosen.Add(Choice.Category, Choice.Value); }
	// The frame to show now for each water, put on its player.
	void Tick(UWorld* World, FCommandBusActors& Actors, float DeltaTime);

private:
	struct FPlay
	{
		bool bOn = false;
		float Time = 0.f;
		TWeakObjectPtr<AActor> Shown; // the frame actor whose mesh is on the player
		TWeakObjectPtr<AStaticMeshActor> Player;
		FString Missing; // the last frame not found, so it is logged once
	};
	FPlay ShowerPlay, TapPlay;
	TMap<FString, FString> Chosen; // item -> option in the room now; unset: A, the scene's default

	FString ChosenOf(const TCHAR* Category) const;
	static void Switch(FPlay& Water, bool bOn);
	void Run(FPlay& Water, UWorld* World, FCommandBusActors& Actors, float DeltaTime, const FCommandBusFlipbook& Book,
		const FString& Prefix, const FString& Follow);
};
