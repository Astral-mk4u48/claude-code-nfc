import { NfcWorkbench } from "@/components/NfcWorkbench";
import { compileNfcRoutine } from "@/lib/compiler";
import { STARTER_PRESETS } from "@/lib/presets";

export default function HomePage() {
  const defaultPreset = STARTER_PRESETS[0]!;
  const initialArtifact = compileNfcRoutine(defaultPreset.config);

  return (
    <NfcWorkbench
      initialConfig={defaultPreset.config}
      initialArtifact={initialArtifact}
    />
  );
}
