#include "CommandBusWater.h"
#include "CommandBusActors.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"

float FCommandBusFlipbook::Advance(float Time, float DeltaTime) const
{
	Time += DeltaTime;
	if (Time >= (StartFrames + LoopFrames) / FramesPerSecond)
	{
		Time -= LoopFrames / FramesPerSecond; // one loop: the same frame, and the float stays small
	}
	return Time;
}

FString FCommandBusFlipbook::Frame(const FString& Prefix, float Time) const
{
	const int32 K = FMath::Max(0, FMath::FloorToInt(Time * FramesPerSecond));
	return K < StartFrames ? FString::Printf(TEXT("%s_S%02d"), *Prefix, K) : FString::Printf(TEXT("%s_L%02d"), *Prefix, K % LoopFrames);
}

FString FCommandBusWater::ChosenOf(const TCHAR* Category) const
{
	const FString* Value = Chosen.Find(Category);
	return Value ? *Value : FString(TEXT("A"));
}

void FCommandBusWater::Switch(FPlay& Water, bool bOn)
{
	if (bOn != Water.bOn)
	{
		Water.bOn = bOn;
		Water.Time = 0.f; // on again: from the start
	}
}

void FCommandBusWater::Tick(UWorld* World, FCommandBusActors& Actors, float DeltaTime)
{
	const FString Head = ChosenOf(TEXT("showerhead")), TapModel = ChosenOf(TEXT("tap"));
	Run(ShowerPlay, World, Actors, DeltaTime, Shower, TEXT("SM_Water_") + Head, TEXT("SM_Showerhead_") + Head);
	Run(TapPlay, World, Actors, DeltaTime, Tap, FString::Printf(TEXT("SM_TapWater_%s_%s"), *TapModel, *ChosenOf(TEXT("washbasin"))),
		TEXT("SM_Tap_") + TapModel);
}

void FCommandBusWater::Run(FPlay& Water, UWorld* World, FCommandBusActors& Actors, float DeltaTime, const FCommandBusFlipbook& Book,
	const FString& Prefix, const FString& Follow)
{
	AActor* Frame = nullptr;
	if (Water.bOn)
	{
		Water.Time = Book.Advance(Water.Time, DeltaTime);
		const FString Name = Book.Frame(Prefix, Water.Time);
		Frame = Actors.Find(World, Name);
		if (!Frame && Water.Missing != Name)
		{
			Water.Missing = Name;
			UE_LOG(LogTemp, Warning, TEXT("[CommandBus] water: no actor %s (%d actors known)"), *Name, Actors.Num());
		}
	}
	if (Frame == Water.Shown.Get())
	{
		return;
	}
	Water.Shown = Frame;
	// One always-present actor takes each frame's mesh. (Showing and hiding the frame actors themselves only worked if
	// the water was first turned on within seconds of the start; later it never rendered, cause unknown.)
	if (!Water.Player.IsValid() && World)
	{
		AStaticMeshActor* Spawned = World->SpawnActor<AStaticMeshActor>();
		if (Spawned)
		{
			UStaticMeshComponent* Mesh = Spawned->GetStaticMeshComponent();
			Mesh->SetMobility(EComponentMobility::Movable);
			Mesh->SetCastShadow(false);
			Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
			Water.Player = Spawned;
		}
	}
	AStaticMeshActor* Player = Water.Player.Get();
	if (!Player)
	{
		return;
	}
	const AStaticMeshActor* FrameMesh = Cast<AStaticMeshActor>(Frame);
	if (!FrameMesh)
	{
		Player->SetActorHiddenInGame(true); // off, or no such frame
		return;
	}
	if (AActor* Fitting = Actors.Find(World, Follow))
	{
		Player->SetActorTransform(Fitting->GetActorTransform()); // the frames are built in place at the origin: moved, it moves too
	}
	Player->GetStaticMeshComponent()->SetStaticMesh(FrameMesh->GetStaticMeshComponent()->GetStaticMesh());
	Player->SetActorHiddenInGame(false);
}
