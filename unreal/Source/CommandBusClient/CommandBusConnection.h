// The WebSocket to the control server, reconnecting every 2 s until it is up (and after it goes away), and the HTTP
// GET /state backup on start. Hands every text message on as it came; parsing is CommandBusMessages'.
#pragma once

#include "CoreMinimal.h"

class IWebSocket;

class COMMANDBUSCLIENT_API FCommandBusConnection
{
public:
	// Owner: the object the connection belongs to; its world runs the retry timer, and no callback runs once it is
	// gone. ServerUrl: ws://host:port.
	FCommandBusConnection(UObject& Owner, const FString& ServerUrl, TFunction<void(const FString&)> OnMessage);

	void Connect();
	void Close();
	// Belt and braces: the WebSocket "state" message on connect already does this, but a plain HTTP GET works even
	// if the first WS message is missed during a slow connect. Its answer (the choices) comes as a "state" message.
	void FetchState();

private:
	TWeakObjectPtr<UObject> Owner;
	FString ServerUrl;
	TFunction<void(const FString&)> OnMessage;
	TSharedPtr<IWebSocket> Socket;
	void RetrySoon();
};
