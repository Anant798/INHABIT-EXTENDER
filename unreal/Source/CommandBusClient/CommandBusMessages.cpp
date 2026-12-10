#include "CommandBusMessages.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

namespace
{
	FCommandBusCamera ReadCamera(const FJsonObject& Json)
	{
		FCommandBusCamera Camera;
		double Value;
		if (Json.TryGetNumberField(TEXT("yaw"), Value))
		{
			Camera.Yaw = Value;
		}
		if (Json.TryGetNumberField(TEXT("pitch"), Value))
		{
			Camera.Pitch = Value;
		}
		return Camera;
	}

	FCommandBusAngle ReadAngle(const FJsonObject& Json)
	{
		FCommandBusAngle Angle;
		double Value;
		if (Json.TryGetNumberField(TEXT("pitch"), Value))
		{
			Angle.Pitch = Value;
		}
		if (Json.TryGetNumberField(TEXT("yaw"), Value))
		{
			Angle.Yaw = Value;
		}
		return Angle;
	}

	FCommandBusTile ReadTile(const FJsonObject& Json)
	{
		FCommandBusTile Tile;
		Json.TryGetBoolField(TEXT("on"), Tile.bOn);
		Json.TryGetNumberField(TEXT("v"), Tile.Version);
		Json.TryGetStringField(TEXT("image"), Tile.Image);
		Json.TryGetNumberField(TEXT("w"), Tile.W);
		Json.TryGetNumberField(TEXT("h"), Tile.H);
		Json.TryGetNumberField(TEXT("grout"), Tile.Grout);
		Json.TryGetStringField(TEXT("groutColor"), Tile.GroutColor);
		Json.TryGetNumberField(TEXT("roughness"), Tile.Roughness);
		Json.TryGetNumberField(TEXT("luster"), Tile.Luster);
		Json.TryGetNumberField(TEXT("brightness"), Tile.Brightness);
		return Tile;
	}

	FCommandBusLayout ReadLayout(const FJsonObject& Json)
	{
		FCommandBusLayout Layout;
		const TSharedPtr<FJsonObject>* Cam;
		if (Json.TryGetObjectField(TEXT("camera"), Cam))
		{
			(*Cam)->TryGetNumberField(TEXT("dx"), Layout.CameraDx);
			(*Cam)->TryGetNumberField(TEXT("dy"), Layout.CameraDy);
		}
		return Layout;
	}

	// An entry that isn't an object with an "objects" array moves nothing, so it is left out.
	TArray<FCommandBusMove> ReadMoves(const TArray<TSharedPtr<FJsonValue>>& Values)
	{
		TArray<FCommandBusMove> Moves;
		for (const TSharedPtr<FJsonValue>& Value : Values)
		{
			const TSharedPtr<FJsonObject>* Json;
			const TArray<TSharedPtr<FJsonValue>>* Objects;
			if (!Value.IsValid() || !Value->TryGetObject(Json) || !(*Json)->TryGetArrayField(TEXT("objects"), Objects))
			{
				continue;
			}
			FCommandBusMove& Move = Moves.AddDefaulted_GetRef();
			(*Json)->TryGetNumberField(TEXT("z"), Move.Z);
			(*Json)->TryGetNumberField(TEXT("sz"), Move.Sz);
			(*Json)->TryGetNumberField(TEXT("x"), Move.X);
			(*Json)->TryGetNumberField(TEXT("y"), Move.Y);
			(*Json)->TryGetNumberField(TEXT("yaw"), Move.Yaw);
			(*Json)->TryGetNumberField(TEXT("sx"), Move.Sx);
			(*Json)->TryGetNumberField(TEXT("sy"), Move.Sy);
			for (const TSharedPtr<FJsonValue>& Name : *Objects)
			{
				Move.Objects.Add(Name->AsString()); // not a string: "", which no actor has
			}
		}
		return Moves;
	}

	// {"x","y","z"}, or {"lost":...}: any "lost" field means no face.
	FCommandBusHead ReadHead(const FJsonObject& Json)
	{
		FCommandBusHead Head;
		Head.bLost = Json.HasField(TEXT("lost"));
		if (!Head.bLost)
		{
			Json.TryGetNumberField(TEXT("x"), Head.X);
			Json.TryGetNumberField(TEXT("y"), Head.Y);
			Json.TryGetNumberField(TEXT("z"), Head.Z);
		}
		return Head;
	}

	FCommandBusState ReadState(const FJsonObject& Json)
	{
		FCommandBusState State;
		const TSharedPtr<FJsonObject>* Camera;
		if (Json.TryGetObjectField(TEXT("camera"), Camera))
		{
			State.Camera = ReadCamera(**Camera);
		}
		const TSharedPtr<FJsonObject>* Layout;
		if (Json.TryGetObjectField(TEXT("layout"), Layout))
		{
			State.Layout = ReadLayout(**Layout);
		}
		const TArray<TSharedPtr<FJsonValue>>* Moves;
		if (Json.TryGetArrayField(TEXT("moves"), Moves))
		{
			State.Moves = ReadMoves(*Moves);
		}
		bool bOn;
		if (Json.TryGetBoolField(TEXT("water"), bOn))
		{
			State.Water = bOn;
		}
		if (Json.TryGetBoolField(TEXT("tap"), bOn))
		{
			State.Tap = bOn;
		}
		const TSharedPtr<FJsonObject>* Angle;
		if (Json.TryGetObjectField(TEXT("angle"), Angle))
		{
			State.Angle = ReadAngle(**Angle);
		}
		const TSharedPtr<FJsonObject>* Tile;
		if (Json.TryGetObjectField(TEXT("tile"), Tile))
		{
			State.Tile = ReadTile(**Tile);
		}
		const TSharedPtr<FJsonObject>* Choices;
		if (Json.TryGetObjectField(TEXT("state"), Choices))
		{
			for (const auto& Pair : (*Choices)->Values)
			{
				FString Value;
				if (Pair.Value->TryGetString(Value))
				{
					State.Choices.Add({Pair.Key, Value});
				}
			}
		}
		return State;
	}
}

FCommandBusMessage ParseCommandBusMessage(const FString& Text)
{
	FCommandBusMessage Message;
	TSharedPtr<FJsonObject> Json;
	TSharedRef<TJsonReader<>> Reader = TJsonReaderFactory<>::Create(Text);
	if (!FJsonSerializer::Deserialize(Reader, Json) || !Json.IsValid())
	{
		Message.Type = ECommandBusMessageType::BadJson;
		return Message;
	}

	FString Type;
	Json->TryGetStringField(TEXT("type"), Type);

	if (Type == TEXT("set"))
	{
		if (Json->TryGetStringField(TEXT("category"), Message.Set.Category) &&
			Json->TryGetStringField(TEXT("value"), Message.Set.Value))
		{
			Message.Type = ECommandBusMessageType::Set;
		}
	}
	else if (Type == TEXT("camera"))
	{
		Message.Type = ECommandBusMessageType::Camera;
		Message.Camera = ReadCamera(*Json);
	}
	else if (Type == TEXT("head"))
	{
		Message.Type = ECommandBusMessageType::Head;
		Message.Head = ReadHead(*Json);
	}
	else if (Type == TEXT("layout"))
	{
		const TSharedPtr<FJsonObject>* Layout;
		if (Json->TryGetObjectField(TEXT("layout"), Layout))
		{
			Message.Type = ECommandBusMessageType::Layout;
			Message.Layout = ReadLayout(**Layout);
		}
	}
	else if (Type == TEXT("moves"))
	{
		const TArray<TSharedPtr<FJsonValue>>* Moves;
		if (Json->TryGetArrayField(TEXT("moves"), Moves))
		{
			Message.Type = ECommandBusMessageType::Moves;
			Message.Moves = ReadMoves(*Moves);
		}
	}
	else if (Type == TEXT("water") || Type == TEXT("tap"))
	{
		Message.Type = Type == TEXT("water") ? ECommandBusMessageType::Water : ECommandBusMessageType::Tap;
		Json->TryGetBoolField(TEXT("on"), Message.bOn);
	}
	else if (Type == TEXT("angle"))
	{
		Message.Type = ECommandBusMessageType::Angle;
		Message.Angle = ReadAngle(*Json);
	}
	else if (Type == TEXT("tile"))
	{
		Message.Type = ECommandBusMessageType::Tile;
		Message.Tile = ReadTile(*Json);
	}
	else if (Type == TEXT("state"))
	{
		Message.Type = ECommandBusMessageType::State;
		Message.State = ReadState(*Json);
	}
	return Message;
}
