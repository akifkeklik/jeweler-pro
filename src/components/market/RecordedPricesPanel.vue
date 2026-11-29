<template>
  <div class="recorded-panel jp-card">
    <div class="panel-header">
      <div class="panel-title-wrap">
        <v-icon size="16" color="success" class="mr-1">mdi-database-clock-outline</v-icon>
        <span class="panel-title">{{ $t('market.recordedTitle') }}</span>
      </div>
      <span class="text-caption text-disabled tabular">{{ $t('market.recordedCount', { count: $n(rows.length) }) }}</span>
    </div>

    <div class="scroll-wrap" tabindex="0" role="region" :aria-label="$t('market.recordedTitle')">
      <table class="jp-enterprise-table">
        <thead>
          <tr>
            <th>{{ $t('market.colInstrument') }}</th>
            <th class="text-right">{{ $t('market.buyLabel') }}</th>
            <th class="text-right">{{ $t('market.sellLabel') }}</th>
            <th class="text-right">{{ $t('market.colRecordedAt') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in rows" :key="p._id || p.symbol || p.type || p.tur">
            <td class="font-weight-medium text-white">{{ p.symbol ? $instrument(p.symbol, p.type) : (p.type || p.tur) }}</td>
            <td class="text-right tabular">{{ money(p.buy, p.currency || 'TRY') }}</td>
            <td class="text-right tabular font-weight-bold text-success">{{ money(p.sell, p.currency || 'TRY') }}</td>
            <td class="text-right tabular text-disabled text-caption">{{ p.createdAt ? dateTime(p.createdAt) : '—' }}</td>
          </tr>
          <tr v-if="!rows.length">
            <td colspan="4" class="text-center text-disabled py-3 text-caption">{{ $t('market.noRecorded') }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from 'vue';
import { dateTime, money } from '@/i18n';
import type { DatabasePriceItem } from '@/services/marketPriceService';

/**
 * Price history recorded by the market data worker, reduced to the latest
 * row per instrument (the API returns rows newest first).
 */
export default defineComponent({
  name: 'RecordedPricesPanel',
  props: {
    prices: { type: Array as PropType<DatabasePriceItem[]>, default: () => [] },
  },
  computed: {
    rows(): DatabasePriceItem[] {
      const seen = new Set<string | undefined>();
      return this.prices.filter((p) => {
        const key = p.symbol || p.type || p.tur;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },
  },
  methods: { dateTime, money },
});
</script>

<style scoped>
.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--jp-border);
}

.panel-title-wrap {
  display: flex;
  align-items: center;
}

.panel-title {
  font-family: 'Manrope', sans-serif;
  font-size: 11px;
  font-weight: 700;
  color: var(--jp-text-emphasis);
}

.scroll-wrap {
  max-height: 140px;
  overflow-y: auto;
}
</style>
