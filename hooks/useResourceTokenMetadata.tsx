"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { ResourceListItem } from "@/lib/server/resources/resource-mentions";
import type { ResourceToken } from "@/lib/resources/resource-tokens";

type ResourceMap = Record<string, ResourceListItem>;

export function useResourceTokenMetadata(
  tokens: ResourceToken[],
  projectId?: string
) {
  const [itemsById, setItemsById] = useState<ResourceMap>({});
  const [refreshKey, setRefreshKey] = useState(0);

  const types = useMemo(() => {
    const set = new Set<string>();
    tokens.forEach((token) => set.add(token.type));
    return Array.from(set);
  }, [tokens]);

  const refresh = useCallback(() => {
    setRefreshKey((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!types.length) {
      setItemsById({});
      return;
    }

    const controller = new AbortController();
    const next: ResourceMap = {};

    Promise.all(
      types.map(async (type) => {
        const params = new URLSearchParams();
        params.set("type", type);
        if (projectId) {
          params.set("projectId", projectId);
        }
        const response = await fetch(
          `/api/obsiflow/resources/list?${params.toString()}`,
          { signal: controller.signal }
        );
        const payload = await response.json().catch(() => null);
        if (!payload?.ok || !Array.isArray(payload.resources)) return;
        payload.resources.forEach((resource: ResourceListItem) => {
          next[resource.id] = resource;
        });
      })
    )
      .then(() => {
        if (!controller.signal.aborted) {
          setItemsById(next);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setItemsById({});
        }
      });

    return () => {
      controller.abort();
    };
  }, [projectId, refreshKey, types]);

  return { itemsById, refresh };
}
