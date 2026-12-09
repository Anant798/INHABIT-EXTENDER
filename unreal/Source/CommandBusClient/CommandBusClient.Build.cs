using UnrealBuildTool;

public class CommandBusClient : ModuleRules
{
	public CommandBusClient(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateIncludePaths.Add(ModuleDirectory); // Tests/ includes the headers beside this file

		PublicDependencyModuleNames.AddRange(new[]
		{
			"Core", "CoreUObject", "Engine",
			"WebSockets", "HTTP", "Json",
			"VariantManagerContent",
		});
	}
}
