"use client";

import { MasterFunctionDefinition } from "@/components/FeedbackWidget/useNemesIA";
import { getNavigationAndCatalogueFunctions } from "@/lib/ads/navigationAndCatalogueFunctions";
import { getClientsAndAssetsFunctions } from "@/lib/ads/clientsAndAssetsFunctions";
import { getInterventionsAndBillingFunctions } from "@/lib/ads/interventionsAndBillingFunctions";

export function getGipMasterFunctions(router: any): MasterFunctionDefinition[] {
  return [
    ...getNavigationAndCatalogueFunctions(router),
    ...getClientsAndAssetsFunctions(router),
    ...getInterventionsAndBillingFunctions(router),
  ];
}

