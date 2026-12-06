import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import HomeView from './HomeView.vue'
import type { Game, Journey, LogEntry } from '../types'
import type { FinishedJourneyEntry } from '../lib/journeyAnalytics'
import type { Ref } from 'vue'

interface HomeBacklogState {
  currentFocus: Ref<Game | null>
  dismissBackupReminder: ReturnType<typeof vi.fn>
  duePausedGames: Ref<Game[]>
  earnedTrophyViews: Ref<unknown[]>
  exportBackup: ReturnType<typeof vi.fn>
  finishedYearOptions: Ref<string[]>
  finishedJourneyEntries: Ref<FinishedJourneyEntry[]>
  formatDate: ReturnType<typeof vi.fn>
  games: Ref<Game[]>
  journeys: Ref<Journey[]>
  logDraft: Ref<string>
  logs: Ref<LogEntry[]>
  recentLogs: Ref<LogEntry[]>
  saveCurrentLog: ReturnType<typeof vi.fn>
  selectGame: ReturnType<typeof vi.fn>
  selectedJourney: Ref<Journey | null>
  setFeedback: ReturnType<typeof vi.fn>
  shouldShowBackupReminder: Ref<boolean>
  snoozePausedGame: ReturnType<typeof vi.fn>
  trophyViews: Ref<unknown[]>
  updateLogEntry: ReturnType<typeof vi.fn>
  updateCurrentJourneyStatus: ReturnType<typeof vi.fn>
}

function game(overrides: Partial<Game>): Game {
  return {
    id: 'game-id',
    title: 'Game',
    status: 'backlog',
    rating: null,
    playTimeHours: null,
    platform: '',
    ownershipType: null,
    tags: [],
    releaseYear: null,
    priority: null,
    developer: null,
    publisher: null,
    coverUrl: null,
    review: '',
    finishedAt: null,
    pausedAt: null,
    nudgeAt: null,
    gotyYear: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: null,
    ...overrides,
  }
}

const backlogStore = vi.hoisted(() => ({ state: null as HomeBacklogState | null }))

function useMockBacklogState() {
  if (!backlogStore.state) {
    throw new Error('Mock backlog state was not initialized.')
  }

  return backlogStore.state
}

vi.mock('../composables/useBacklog', async () => {
  const { ref } = await vi.importActual<typeof import('vue')>('vue')
  backlogStore.state = {
    currentFocus: ref<Game | null>(null),
    dismissBackupReminder: vi.fn(),
    duePausedGames: ref<Game[]>([]),
    earnedTrophyViews: ref([]),
    exportBackup: vi.fn(),
    finishedYearOptions: ref<string[]>([]),
    finishedJourneyEntries: ref<FinishedJourneyEntry[]>([]),
    formatDate: vi.fn((value: string) => value),
    games: ref<Game[]>([]),
    journeys: ref<Journey[]>([]),
    logDraft: ref(''),
    logs: ref<LogEntry[]>([]),
    recentLogs: ref<LogEntry[]>([]),
    saveCurrentLog: vi.fn(),
    selectGame: vi.fn(),
    selectedJourney: ref<Journey | null>(null),
    setFeedback: vi.fn(),
    shouldShowBackupReminder: ref(false),
    snoozePausedGame: vi.fn(),
    trophyViews: ref([]),
    updateLogEntry: vi.fn(),
    updateCurrentJourneyStatus: vi.fn(),
  }

  return {
    useBacklog: useMockBacklogState,
  }
})

vi.mock('vue-router', () => ({
  RouterLink: defineComponent({
    name: 'RouterLink',
    setup(_, { slots }) {
      return () => h('a', slots.default?.())
    },
  }),
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('embla-carousel', () => ({
  default: () => ({
    destroy: vi.fn(),
    on: vi.fn(),
    scrollTo: vi.fn(),
    selectedScrollSnap: () => 0,
  }),
}))

const CoverStub = defineComponent({
  name: 'CoverStub',
  props: {
    title: {
      type: String,
      required: true,
    },
  },
  setup(props) {
    return () => h('span', props.title)
  },
})

const ButtonStub = defineComponent({
  name: 'ButtonStub',
  setup(_, { slots }) {
    return () => h('button', slots.default?.())
  },
})

describe('HomeView', () => {
  beforeEach(() => {
    const backlogState = useMockBacklogState()
    backlogState.currentFocus.value = null
    backlogState.duePausedGames.value = []
    backlogState.earnedTrophyViews.value = []
    backlogState.finishedYearOptions.value = []
    backlogState.games.value = []
    backlogState.logDraft.value = ''
    backlogState.logs.value = []
    backlogState.recentLogs.value = []
    backlogState.selectedJourney.value = null
    backlogState.shouldShowBackupReminder.value = false
    backlogState.trophyViews.value = []
    vi.clearAllMocks()

    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
  })

  it('surfaces playing and ongoing games on Home, not finished or paused games', () => {
    const backlogState = useMockBacklogState()
    backlogState.games.value = [
      game({ id: 'playing', title: 'Active Quest', status: 'playing' }),
      game({ id: 'ongoing', title: 'Endless Season', status: 'ongoing' }),
      game({ id: 'finished', title: 'Old Credits', status: 'finished' }),
      game({ id: 'paused', title: 'Quiet Pause', status: 'paused' }),
    ]

    const wrapper = mount(HomeView, {
      global: {
        stubs: {
          GameCover: CoverStub,
          HomeChoiceCard: true,
          HomeEmptyState: true,
          IconExternalLink: true,
          RouterLink: defineComponent({
            name: 'RouterLink',
            setup(_, { slots }) {
              return () => h('a', slots.default?.())
            },
          }),
          TrophyIcon: true,
          VBtn: ButtonStub,
          VTextarea: true,
          VDialog: true,
          VCard: true,
          VCardTitle: true,
          VCardText: true,
          VCardActions: true,
        },
      },
    })

    expect(wrapper.text()).toContain('Active Quest')
    expect(wrapper.text()).toContain('Endless Season')
    expect(wrapper.text()).not.toContain('Old Credits')
    expect(wrapper.text()).not.toContain('Quiet Pause')
    expect(backlogState.selectGame).toHaveBeenCalledWith('playing')
  })

  it('offers share and edit controls for each recent log', () => {
    const backlogState = useMockBacklogState()
    const active = game({ id: 'active', title: 'Active Quest', status: 'playing' })
    backlogState.games.value = [active]
    backlogState.currentFocus.value = active
    backlogState.selectedJourney.value = {
      id: 'active:journey',
      gameId: active.id,
      status: 'playing',
      platform: 'Switch',
      ownershipType: null,
      priority: null,
      rating: null,
      review: '',
      playTimeHours: null,
      startedAt: null,
      finishedAt: null,
      pausedAt: null,
      nudgeAt: null,
      gotyYear: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      deletedAt: null,
    }
    backlogState.recentLogs.value = [{
      id: 'log-1',
      gameId: active.id,
      content: 'A neat little moment.',
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-06-01T00:00:00.000Z',
      deletedAt: null,
    }]

    const wrapper = mount(HomeView, {
      global: {
        stubs: {
          GameCover: CoverStub,
          HomeChoiceCard: true,
          HomeEmptyState: true,
          IconExternalLink: true,
          RouterLink: true,
          TrophyIcon: true,
          VBtn: ButtonStub,
          VTextarea: true,
          VDialog: true,
          VCard: true,
          VCardTitle: true,
          VCardText: true,
          VCardActions: true,
        },
      },
    })

    expect(wrapper.get('button[aria-label="Share log entry"]')).toBeTruthy()
    expect(wrapper.get('button[aria-label="Edit log entry"]')).toBeTruthy()
  })
})
