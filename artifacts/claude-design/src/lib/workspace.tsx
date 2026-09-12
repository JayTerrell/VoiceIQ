import { createContext, useContext, ReactNode, useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { useGetWorkspace, useSaveWorkspace } from '@workspace/api-client-react';
import { WorkspaceData, Source } from '@workspace/api-client-react/schemas';

const INITIAL_SOURCES: Source[] = [
  { id: "s1", name: "Résumé", meta: "PDF · uploaded Jul 12", state: "Read" },
  { id: "s2", name: "Four project write-ups", meta: "Pasted · Jul 12", state: "Read" },
  { id: "s3", name: "Intake conversation", meta: "18 minutes · Jul 12", state: "Read" },
  { id: "s4", name: "Writing samples", meta: "Would let us match your rhythm", state: "Not added" }
];

const INITIAL_DATA: WorkspaceData = {
  captures: [],
  draft: "I told myself I was waiting for the right moment. Two years of the same sentence, and the moment never came, because it was never a moment. It was a decision I kept postponing by calling it timing.",
  planGoal: "Be known for one thing",
  sources: INITIAL_SOURCES,
  published: [],
  selectedCaptureId: null,
  selectedAngle: null,
};

interface WorkspaceContextValue {
  data: WorkspaceData;
  isLoading: boolean;
  isSaving: boolean;
  saveError: Error | null;
  saveData: (newData: Partial<WorkspaceData>) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { data: workspace, isLoading } = useGetWorkspace();
  const saveMutation = useSaveWorkspace();
  const [localData, setLocalData] = useState<WorkspaceData>(INITIAL_DATA);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<Error | null>(null);

  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const dataRef = useRef<WorkspaceData>(localData);
  dataRef.current = localData;
  const mutateAsyncRef = useRef(saveMutation.mutateAsync);
  mutateAsyncRef.current = saveMutation.mutateAsync;

  useEffect(() => {
    if (workspace?.data) {
      const next = {
        ...INITIAL_DATA,
        ...workspace.data,
      };
      setLocalData(next);
      dataRef.current = next;
    }
  }, [workspace]);

  const saveData = useCallback((newData: Partial<WorkspaceData>): Promise<void> => {
    const operation = saveQueue.current.catch(() => undefined).then(async () => {
      setIsSaving(true);
      setSaveError(null);
      try {
        const nextData = { ...dataRef.current, ...newData };
        setLocalData(nextData);
        dataRef.current = nextData;
        await mutateAsyncRef.current({ data: { data: nextData } });
      } catch (error) {
        setSaveError(error instanceof Error ? error : new Error(String(error)));
        throw error;
      } finally {
        setIsSaving(false);
      }
    });
    saveQueue.current = operation.catch(() => undefined);
    return operation;
  }, []);

  const val = useMemo(() => ({
    data: localData,
    isLoading,
    isSaving,
    saveError,
    saveData
  }), [localData, isLoading, isSaving, saveError, saveData]);

  return <WorkspaceContext.Provider value={val}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used within WorkspaceProvider");
  return ctx;
}