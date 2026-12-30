'use client';

import type { FeedResponse } from '@madison/core/madison';
import { FilterDropdown, type FilterOption } from '@/components/ui/filter-dropdown';
import { ACTIVE_FILTER, FilterField } from './filters';
import { ALL } from './paged-list';
import { usePlatform } from './platform';

const WINDOW_OPTIONS: FilterOption[] = [
  { value: '1', label: 'Hoje' },
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: ALL, label: 'Todo o período' },
];

/** What each ad platform calls its levels; with both platforms in view the filters keep Google's words. */
const PLATFORM_TERMS: Record<'google' | 'meta', { adGroup: string; adGroups: string }> = {
  google: { adGroup: 'Grupo de anúncios', adGroups: 'grupos de anúncios' },
  meta: { adGroup: 'Conjunto de anúncios', adGroups: 'conjuntos de anúncios' },
};

export interface Scope {
  days: string;
  campaignId: string;
  adGroupId?: string;
}

/** The dates of a list, always in view beside its other filters. `defaultDays` is the window the tab opens on; anything else reads as a filter that is set. */
export function DaysFilter({ value, defaultDays, onChange }: { value: string; defaultDays: string; onChange: (days: string) => void }) {
  return (
    <FilterDropdown
      value={value}
      onChange={onChange}
      options={WINDOW_OPTIONS}
      align="start"
      className={value === defaultDays ? undefined : ACTIVE_FILTER}
    />
  );
}

/** The campaign (and with `adGroups` the ad group) a list is narrowed to, the same fields in every tab's filters. */
export function ScopeFields({
  scopes,
  value,
  onChange,
  adGroups = false,
}: {
  scopes: FeedResponse['scopes'] | undefined;
  value: Omit<Scope, 'days'>;
  onChange: (patch: Partial<Scope>) => void;
  adGroups?: boolean;
}) {
  const terms = PLATFORM_TERMS[usePlatform() === 'meta' ? 'meta' : 'google'];
  const campaignOptions: FilterOption[] = [
    { value: ALL, label: 'Todas as campanhas' },
    ...(scopes?.campaigns ?? []).map(({ id, name }) => ({ value: id, label: name })),
  ];
  const adGroupOptions: FilterOption[] = [
    { value: ALL, label: `Todos os ${terms.adGroups}` },
    ...(scopes?.adGroups ?? [])
      .filter((adGroup) => value.campaignId === ALL || adGroup.campaignId === value.campaignId)
      .map(({ id, name }) => ({ value: id, label: name })),
  ];
  return (
    <>
      <FilterField
        label="Campanha"
        value={value.campaignId}
        options={campaignOptions}
        searchPlaceholder="Buscar campanha..."
        onChange={(campaignId) => onChange({ campaignId, ...(adGroups ? { adGroupId: ALL } : {}) })}
      />
      {adGroups ? (
        <FilterField
          label={terms.adGroup}
          value={value.adGroupId ?? ALL}
          options={adGroupOptions}
          searchPlaceholder={`Buscar ${terms.adGroup.toLowerCase()}...`}
          onChange={(adGroupId) => onChange({ adGroupId })}
        />
      ) : null}
    </>
  );
}
