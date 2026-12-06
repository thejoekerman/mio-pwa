<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import GameLibraryPanel from '../components/GameLibraryPanel.vue'
import { useBacklog } from '../composables/useBacklog'
import type { GameOwnershipFilter, GameSortOption, LibraryStatusFilter } from '../types'
const router = useRouter()
const {
  filteredGames,
  displayStatusByGameId,
  finishedYearFilter,
  finishedYearOptions,
  games,
  gotyFilter,
  gotyGameIds,
  ownershipFilter,
  resetLibraryFilters,
  searchQuery,
  selectGame,
  selectedGameId,
  sortOption,
  statusFilter,
  updateCurrentJourneyStatus,
} = useBacklog()

const hasActiveFilters = computed(
  () =>
    searchQuery.value.trim().length > 0 ||
    ownershipFilter.value !== 'all' ||
    gotyFilter.value !== 'all' ||
    (statusFilter.value === 'finished' && finishedYearFilter.value !== 'all') ||
    statusFilter.value !== 'backlog' ||
    sortOption.value !== 'created-desc',
)

function handleLibraryUpdate(payload: {
  finishedYearFilter?: 'all' | string
  gotyFilter?: 'all' | 'goty'
  ownershipFilter?: GameOwnershipFilter
  searchQuery?: string
  sortOption?: GameSortOption
  statusFilter?: LibraryStatusFilter
}) {
  if (payload.searchQuery !== undefined) {
    searchQuery.value = payload.searchQuery
  }

  if (payload.sortOption !== undefined) {
    sortOption.value = payload.sortOption
  }

  if (payload.ownershipFilter !== undefined) {
    ownershipFilter.value = payload.ownershipFilter
  }

  if (payload.statusFilter !== undefined) {
    statusFilter.value = payload.statusFilter

    if (payload.statusFilter !== 'finished') {
      finishedYearFilter.value = 'all'
    }
  }

  if (payload.finishedYearFilter !== undefined) {
    finishedYearFilter.value = payload.finishedYearFilter
  }

  if (payload.gotyFilter !== undefined) {
    gotyFilter.value = payload.gotyFilter
  }
}

async function openGame(gameId: string) {
  await selectGame(gameId)
  await router.push({ name: 'game', params: { gameId } })
}
</script>

<template>
  <div class="view-stack">
    <GameLibraryPanel
      :change-game-status="updateCurrentJourneyStatus"
      :filtered-games="filteredGames"
      :display-status-by-game-id="displayStatusByGameId"
      :finished-year-filter="finishedYearFilter"
      :finished-year-options="finishedYearOptions"
      :games-count="games.length"
      :goty-filter="gotyFilter"
      :goty-game-ids="gotyGameIds"
      :has-active-filters="hasActiveFilters"
      :ownership-filter="ownershipFilter"
      :search-query="searchQuery"
      :selected-game-id="selectedGameId"
      :sort-option="sortOption"
      :status-filter="statusFilter"
      @reset-filters="resetLibraryFilters"
      @select-game="openGame"
      @update="handleLibraryUpdate"
    />
  </div>
</template>
