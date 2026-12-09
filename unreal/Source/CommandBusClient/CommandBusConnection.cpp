#include "CommandBusConnection.h"
#include "Engine/World.h"
#include "HttpModule.h"
#include "Interfaces/IHttpResponse.h"
#include "IWebSocket.h"
#include "Modules/ModuleManager.h"
#include "TimerManager.h"
#include "WebSocketsModule.h"

FCommandBusConnection::FCommandBusConnection(UObject& InOwner, const FString& InServerUrl, TFunction<void(const FString&)> InOnMessage)
	: Owner(&InOwner), ServerUrl(InServerUrl), OnMessage(MoveTemp(InOnMessage))
{
}

void FCommandBusConnection::Connect()
{
	UObject* Self = Owner.Get();
	if (!Self)
	{
		return;
	}
	if (!FModuleManager::Get().IsModuleLoaded("WebSockets"))
	{
		FModuleManager::Get().LoadModule("WebSockets");
	}

	Socket = FWebSocketsModule::Get().CreateWebSocket(ServerUrl);

	Socket->OnConnected().AddLambda([]()
	{
		UE_LOG(LogTemp, Log, TEXT("[CommandBus] connected"));
	});
	// A failed connect (server not up yet) fires only OnConnectionError, never OnClosed: retry from both.
	Socket->OnConnectionError().AddWeakLambda(Self, [this](const FString& Error)
	{
		UE_LOG(LogTemp, Warning, TEXT("[CommandBus] connection error: %s, retrying in 2s"), *Error);
		RetrySoon();
	});
	Socket->OnClosed().AddWeakLambda(Self, [this](int32, const FString&, bool)
	{
		UE_LOG(LogTemp, Warning, TEXT("[CommandBus] closed, retrying in 2s"));
		RetrySoon();
	});
	Socket->OnMessage().AddWeakLambda(Self, [this](const FString& Message) { OnMessage(Message); });

	Socket->Connect();
}

void FCommandBusConnection::RetrySoon()
{
	UObject* Self = Owner.Get();
	if (UWorld* World = Self ? Self->GetWorld() : nullptr)
	{
		FTimerHandle Unused;
		World->GetTimerManager().SetTimer(Unused, FTimerDelegate::CreateWeakLambda(Self, [this]() { Connect(); }), 2.0f, false);
	}
}

void FCommandBusConnection::Close()
{
	if (Socket.IsValid() && Socket->IsConnected())
	{
		Socket->Close();
	}
}

void FCommandBusConnection::FetchState()
{
	UObject* Self = Owner.Get();
	if (!Self)
	{
		return;
	}
	FString Host = ServerUrl;
	Host.ReplaceInline(TEXT("ws://"), TEXT("http://"));
	Host.ReplaceInline(TEXT("wss://"), TEXT("https://"));

	TSharedRef<IHttpRequest, ESPMode::ThreadSafe> Request = FHttpModule::Get().CreateRequest();
	Request->SetURL(Host + TEXT("/state"));
	Request->SetVerb(TEXT("GET"));
	Request->OnProcessRequestComplete().BindWeakLambda(Self,
		[this](FHttpRequestPtr, FHttpResponsePtr Response, bool bSuccess)
		{
			if (bSuccess && Response.IsValid() && Response->GetResponseCode() == 200)
			{
				OnMessage(FString::Printf(TEXT("{\"type\":\"state\",\"state\":%s}"), *Response->GetContentAsString()));
			}
		});
	Request->ProcessRequest();
}
