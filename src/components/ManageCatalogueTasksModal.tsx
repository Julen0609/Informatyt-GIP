"use client";

import React from "react";
import ProcessHierarchyEditor, { ProcessHierarchyEditorProps } from "./ProcessHierarchyEditor";

export type ManageCatalogueTasksModalProps = ProcessHierarchyEditorProps;

export default function ManageCatalogueTasksModal(props: ManageCatalogueTasksModalProps) {
  return <ProcessHierarchyEditor {...props} />;
}
