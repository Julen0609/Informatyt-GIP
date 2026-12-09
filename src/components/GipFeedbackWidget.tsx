"use client";

import React, { useMemo } from "react";
import { useRouter } from "next/navigation";
import FeedbackWidget from "@/components/FeedbackWidget";
import { getGipMasterFunctions } from "@/lib/gipMasterFunctions";

export default function GipFeedbackWidget() {
  const router = useRouter();
  const masterFunctions = useMemo(() => getGipMasterFunctions(router), [router]);

  return <FeedbackWidget softwareName="GIP" masterFunctions={masterFunctions} />;
}

