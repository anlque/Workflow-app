export type WorkflowEditorSaveHandle = Readonly<{
  save(): Promise<boolean>;
}>;
