import { Boxes, Code2, SlidersHorizontal, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { CadParameter, ExportFormat, ModelMetrics, ProjectVersion, ViewSettings } from '@/types';
import type { CompilerState } from '@/hooks/useCadCompiler';
import { CodePanel } from './CodePanel';
import { ParameterPanel } from './ParameterPanel';
import { PropertiesPanel } from './PropertiesPanel';

export type InspectorTab = 'parameters' | 'code' | 'properties';

export interface RightPanelProps {
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  parameters: CadParameter[];
  onParameterChange: (parameter: CadParameter, value: number | string) => void;
  code: string;
  onCodeChange: (value: string) => void;
  onRun: (value: string) => void;
  compiler: CompilerState;
  metrics: ModelMetrics | null;
  settings: ViewSettings;
  onSettingsChange: (patch: Partial<ViewSettings>) => void;
  modelName: string;
  summary: string;
  onExport: (format: ExportFormat) => void;
  exporting: ExportFormat | null;
  versions: ProjectVersion[];
  onRestoreVersion: (version: ProjectVersion) => void;
  onClose?: () => void;
}

export function RightPanel({
  tab,
  onTabChange,
  parameters,
  onParameterChange,
  code,
  onCodeChange,
  onRun,
  compiler,
  metrics,
  settings,
  onSettingsChange,
  modelName,
  summary,
  onExport,
  exporting,
  versions,
  onRestoreVersion,
  onClose,
}: RightPanelProps) {
  return (
    <aside className="flex h-full min-h-0 w-full flex-col border-l border-border/70 bg-panel/95 backdrop-blur-xl xl:bg-panel/55">
      <div className="panel-header">
        <span className="label-caps">Inspector</span>
        <div className="flex items-center gap-1.5">
          <Badge variant={parameters.length > 0 ? 'primary' : 'default'}>{parameters.length} params</Badge>
          {onClose && (
            <Button variant="ghost" size="icon-sm" className="xl:hidden" onClick={onClose} aria-label="Close inspector">
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => onTabChange(value as InspectorTab)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="px-3 pb-2 pt-2.5">
          <TabsList>
            <TabsTrigger value="parameters">
              <SlidersHorizontal className="h-3 w-3" />
              Parameters
            </TabsTrigger>
            <TabsTrigger value="code">
              <Code2 className="h-3 w-3" />
              Code
            </TabsTrigger>
            <TabsTrigger value="properties">
              <Boxes className="h-3 w-3" />
              Specs
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="parameters" className="min-h-0 flex-1 overflow-y-auto px-3">
          <ParameterPanel
            parameters={parameters}
            onParameterChange={onParameterChange}
            onOpenCode={() => onTabChange('code')}
          />
        </TabsContent>

        <TabsContent value="code" className="min-h-0 flex-1 overflow-hidden px-3">
          <CodePanel code={code} onCodeChange={onCodeChange} onRun={onRun} compiler={compiler} />
        </TabsContent>

        <TabsContent value="properties" className="min-h-0 flex-1 overflow-y-auto px-3">
          <PropertiesPanel
            settings={settings}
            onSettingsChange={onSettingsChange}
            metrics={metrics}
            compiler={compiler}
            parameterCount={parameters.length}
            modelName={modelName}
            summary={summary}
            onExport={onExport}
            exporting={exporting}
            versions={versions}
            onRestoreVersion={onRestoreVersion}
          />
        </TabsContent>
      </Tabs>
    </aside>
  );
}
