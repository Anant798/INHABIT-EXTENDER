#include "CommandBusWallTile.h"
#include "CommandBusActors.h"
#include "CommandBusVariants.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/Texture2D.h"
#include "HttpModule.h"
#include "ImageUtils.h"
#include "Interfaces/IHttpResponse.h"
#include "Materials/MaterialInstanceDynamic.h"

FCommandBusTileLook CommandBusTileLook(const FCommandBusTile& Tile)
{
	FCommandBusTileLook Look;
	Look.TileW = FMath::Clamp(static_cast<float>(Tile.W), 20.f, 2400.f) / 10.f;
	Look.TileH = FMath::Clamp(static_cast<float>(Tile.H), 20.f, 2400.f) / 10.f;
	Look.GroutWidth = FMath::Clamp(static_cast<float>(Tile.Grout), 0.f, 30.f);
	Look.GroutColor = FLinearColor::FromSRGBColor(FColor::FromHex(Tile.GroutColor));
	Look.Roughness = FMath::Clamp(static_cast<float>(Tile.Roughness), 0.f, 1.f);
	Look.Metallic = FMath::Clamp(static_cast<float>(Tile.Luster), 0.f, 1.f);
	const float B = static_cast<float>(Tile.Brightness);
	Look.Tint = FLinearColor(B, B, B, 1.f);
	return Look;
}

FString CommandBusTileUrl(const FString& ServerUrl, const FString& Image, int32 Version)
{
	FString Host = ServerUrl;
	Host.ReplaceInline(TEXT("ws://"), TEXT("http://"));
	Host.ReplaceInline(TEXT("wss://"), TEXT("https://"));
	return Host + Image + FString::Printf(TEXT("?v=%d"), Version);
}

TArray<FString> CommandBusTileWalls()
{
	TArray<FString> Names = {TEXT("SM_Room_Wall_South"), TEXT("SM_Room_Wall_North"), TEXT("SM_Room_Wall_East"),
		TEXT("SM_Room_Wall_West"), TEXT("SM_Room_Ledge")};
	for (const TCHAR* Wall : {TEXT("S"), TEXT("N"), TEXT("W"), TEXT("E")})
	{
		for (const TCHAR* Piece : {TEXT("L"), TEXT("R"), TEXT("H")})
		{
			Names.Add(FString::Printf(TEXT("SM_WallPiece_%s_%s"), Wall, Piece));
		}
	}
	return Names;
}

void FCommandBusWallTile::Choose(const FCommandBusSet& Choice)
{
	if (Choice.Category == TEXT("walltile"))
	{
		Chosen = Choice.Value;
	}
}

void FCommandBusWallTile::Set(UObject& Owner, FCommandBusActors& Actors, TSoftObjectPtr<ALevelVariantSetsActor>& VariantSets,
	const FString& ServerUrl, const FCommandBusTile& Tile)
{
	if (!Tile.bOn)
	{
		Settings.Reset();
		Texture.Reset();
		TextureVersion = -1;
		if (Material)
		{
			Material.Reset(); // the walls get their catalogue tile back
			SwitchCommandBusVariant(Owner.GetWorld(), VariantSets, {TEXT("walltile"), Chosen});
		}
		return;
	}
	Settings = Tile;
	if (Texture && TextureVersion == Tile.Version)
	{
		Show(Owner.GetWorld(), Actors);
		return;
	}
	if (Fetching == Tile.Version)
	{
		return; // on its way: the latest settings are applied when it lands
	}
	Fetch(Owner, Actors, CommandBusTileUrl(ServerUrl, Tile.Image, Tile.Version), Tile.Version);
}

void FCommandBusWallTile::Fetch(UObject& Owner, FCommandBusActors& Actors, const FString& Url, int32 Version)
{
	Fetching = Version;
	TSharedRef<IHttpRequest, ESPMode::ThreadSafe> Request = FHttpModule::Get().CreateRequest();
	Request->SetURL(Url);
	Request->SetVerb(TEXT("GET"));
	TWeakObjectPtr<UObject> Self(&Owner);
	Request->OnProcessRequestComplete().BindWeakLambda(&Owner,
		[this, Self, &Actors, Version](FHttpRequestPtr, FHttpResponsePtr Response, bool bSuccess)
		{
			if (Fetching == Version)
			{
				Fetching = -1;
			}
			if (!bSuccess || !Response.IsValid() || Response->GetResponseCode() != 200)
			{
				UE_LOG(LogTemp, Warning, TEXT("[CommandBus] tile picture: no answer"));
				return;
			}
			if (!Settings.IsSet())
			{
				return; // turned off while it was on its way
			}
			UTexture2D* Picture = FImageUtils::ImportBufferAsTexture2D(Response->GetContent());
			if (!Picture)
			{
				UE_LOG(LogTemp, Warning, TEXT("[CommandBus] tile picture: not a picture Unreal can read"));
				return;
			}
			Picture->AddressX = TA_Wrap;
			Picture->AddressY = TA_Wrap;
			Picture->Filter = TF_Trilinear;
			Picture->UpdateResource();
			Texture.Reset(Picture);
			TextureVersion = Version;
			if (Settings->Version == Version && Self.IsValid())
			{
				Show(Self->GetWorld(), Actors);
			}
		});
	Request->ProcessRequest();
}

void FCommandBusWallTile::Show(UWorld* World, FCommandBusActors& Actors)
{
	if (!Settings.IsSet() || !Texture || !World)
	{
		return;
	}
	const TArray<FString> Walls = CommandBusTileWalls();
	if (!Material)
	{
		// From a wall's own material (an M_Inhabit instance), so every parameter not set here is the wall's.
		for (const FString& Name : Walls)
		{
			if (const AStaticMeshActor* Wall = Cast<AStaticMeshActor>(Actors.Find(World, Name)))
			{
				if (UMaterialInterface* Parent = Wall->GetStaticMeshComponent()->GetMaterial(0))
				{
					Material.Reset(UMaterialInstanceDynamic::Create(Parent, GetTransientPackage()));
					break;
				}
			}
		}
		if (!Material)
		{
			return;
		}
	}
	const FCommandBusTileLook Look = CommandBusTileLook(Settings.GetValue());
	UMaterialInstanceDynamic* M = Material.Get();
	M->SetTextureParameterValue(TEXT("BaseTex"), Texture.Get());
	M->SetScalarParameterValue(TEXT("UseBaseTex"), 1.f);
	for (const TCHAR* Off : {TEXT("UseRoughTex"), TEXT("UseMetalTex"), TEXT("UseNormalTex")})
	{
		M->SetScalarParameterValue(Off, 0.f);
	}
	M->SetScalarParameterValue(TEXT("UseWorldUV"), 1.f);
	M->SetScalarParameterValue(TEXT("AutoAxis"), 1.f);
	M->SetScalarParameterValue(TEXT("TileW"), Look.TileW);
	M->SetScalarParameterValue(TEXT("TileH"), Look.TileH);
	M->SetScalarParameterValue(TEXT("GroutWidth"), Look.GroutWidth);
	M->SetVectorParameterValue(TEXT("GroutColor"), Look.GroutColor);
	M->SetScalarParameterValue(TEXT("Roughness"), Look.Roughness);
	M->SetScalarParameterValue(TEXT("Metallic"), Look.Metallic);
	M->SetVectorParameterValue(TEXT("Tint"), Look.Tint);
	for (const FString& Name : Walls)
	{
		if (const AStaticMeshActor* Wall = Cast<AStaticMeshActor>(Actors.Find(World, Name)))
		{
			Wall->GetStaticMeshComponent()->SetMaterial(0, M);
		}
	}
}
