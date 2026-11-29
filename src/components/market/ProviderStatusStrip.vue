<template>
  <div class="provider-status-strip jp-card">
    <div v-for="p in providers" :key="p.id" class="provider-info-item">
      <span class="status-indicator-dot" :class="providerDot(p.status)"></span>
      <span class="provider-name">{{ p.name }}:</span>
      <span class="provider-meta tabular" :title="p.status !== 'ok' && $i18n.language === 'tr' ? (p.error || undefined) : undefined">
        {{ p.status === 'ok' ? $t('market.providerQuotes', { count: $n(p.quoteCount) }) : statusLabel(p.status) }}
      </span>
    </div>
    <div v-if="verified" class="integrity-badge">
      <v-icon size="12" color="success" class="mr-1">mdi-shield-check</v-icon>
      {{ $t('market.verified') }}
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from 'vue';
import { tOptional } from '@/i18n';
import type { ProviderStatus } from '@/services/marketPriceService';
import { providerDot } from '@/services/marketSessionView';

/** One line per market data provider: working, market closed, unreachable or not configured. */
export default defineComponent({
  name: 'ProviderStatusStrip',
  props: {
    providers: { type: Array as PropType<ProviderStatus[]>, default: () => [] },
    /** Shown only while at least one live quote is on screen. */
    verified: { type: Boolean, default: false },
  },
  methods: {
    providerDot,
    statusLabel(status: string) {
      return tOptional(`market.providerStatus.${status}`, status || '—');
    },
  },
});
</script>

<style scoped>
.provider-status-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  font-size: 10px;
  background: rgba(0, 0, 0, 0.2);
}

.provider-info-item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.status-indicator-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.status-indicator-dot.ok {
  background-color: var(--jp-success);
}

.status-indicator-dot.warn {
  background-color: var(--jp-warning);
}

.status-indicator-dot.err {
  background-color: var(--jp-danger);
}

.status-indicator-dot.off {
  background-color: var(--jp-text-muted);
  opacity: 0.5;
}

.provider-name {
  color: var(--jp-text-muted);
  font-weight: 600;
}

.provider-meta {
  color: var(--jp-text);
}

.integrity-badge {
  margin-left: auto;
  display: flex;
  align-items: center;
  font-size: 10px;
  color: var(--jp-success);
  font-weight: 600;
}
</style>
