<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '../i18n'
import GameCover from './GameCover.vue'
import {
  GAME_OWNERSHIP_TYPES,
  GAME_PRIORITIES,
  GAME_STATUSES,
  PLATFORM_OPTIONS,
  SUGGESTED_TAGS,
  type GameFormState,
} from '../types'
import {
  getWikidataGameMetadata,
  getWikipediaCoverSuggestion,
  searchWikidataGames,
  type WikipediaCoverSuggestion,
  type WikidataGameMetadata,
  type WikidataGameSuggestion,
} from '../lib/wikidataClient'
import { addDaysDate } from '../lib/dateUtils'
import { isOffline } from '../lib/network'
import { dedupeTags } from '../lib/tags'
const { statusLabel, t, tagLabel } = useI18n()

const {
  canRateCurrentStatus,
  createdAt,
  formatDate,
  isSaving,
  updatedAt,
} = defineProps<{
  canRateCurrentStatus: boolean
  createdAt?: string | null
  formatDate?: (value: string) => string
  isSaving: boolean
  updatedAt?: string | null
}>()

const form = defineModel<GameFormState>('form', { required: true })

const emit = defineEmits<{
  cancel: []
  delete: []
  save: []
}>()

const gotyEnabled = computed({
  get: () => form.value.gotyYear.trim() !== '',
  set: (value: boolean) => {
    if (value) {
      if (form.value.gotyYear.trim() === '') {
        form.value.gotyYear = form.value.finishedAt.slice(0, 4) || String(new Date().getFullYear())
      }
    } else {
      form.value.gotyYear = ''
    }
  },
})

const wikidataSuggestions = ref<WikidataGameSuggestion[]>([])
const isSearchingWikidata = ref(false)
const wikidataSearchFailed = ref(false)
const wikidataSearchCompleted = ref(false)
const wikipediaCoverSuggestion = ref<WikipediaCoverSuggestion | null>(null)
const metadataSuggestion = ref<WikidataGameMetadata | null>(null)
const selectedMetadataFields = ref({
  developer: false,
  publisher: false,
  releaseYear: false,
  tags: false,
})
const isLoadingWikipediaCover = ref(false)
let wikidataSearchTimer: number | null = null
let wikidataAbortController: AbortController | null = null

const selectedTags = computed(() =>
  form.value.tags
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean),
)

const showPlayTimeField = computed(() => form.value.id !== null || form.value.status === 'finished')

const statusOptions = computed(() =>
  GAME_STATUSES.map((status) => ({
    title: statusLabel(status),
    value: status,
  })),
)

const availablePlatforms = computed(() => {
  const sortedPlatforms = [...PLATFORM_OPTIONS].sort((left, right) => left.localeCompare(right))

  if (
    form.value.platform &&
    !PLATFORM_OPTIONS.includes(form.value.platform as (typeof PLATFORM_OPTIONS)[number])
  ) {
    return [form.value.platform, ...sortedPlatforms]
  }

  return sortedPlatforms
})

const ownershipOptions = computed(() => [
  { title: t('ownership.unset'), value: '' },
  ...GAME_OWNERSHIP_TYPES.map((ownershipType) => ({
    title: t(`ownership.${ownershipType}`),
    value: ownershipType,
  })),
])

const pauseNudgeOptions = computed(() => {
  const options = [
    { title: t('form.pauseNudgeNone'), value: '' },
    { title: t('form.pauseNudgeOneWeek'), value: addDaysDate(7) },
    { title: t('form.pauseNudgeTwoWeeks'), value: addDaysDate(14) },
    { title: t('form.pauseNudgeOneMonth'), value: addDaysDate(30) },
  ]

  if (form.value.nudgeAt && !options.some((option) => option.value === form.value.nudgeAt)) {
    options.push({
      title: t('form.pauseNudgeCurrent', { date: form.value.nudgeAt }),
      value: form.value.nudgeAt,
    })
  }

  return options
})

const priorityOptions = computed(() => [
  { title: t('form.priorityUnset'), value: '' },
  ...GAME_PRIORITIES.map((priority) => ({
    title: t(`priority.${priority}`),
    value: priority,
  })),
])

const suggestedTagOptions = computed(() =>
  SUGGESTED_TAGS.map((tag) => ({
    title: tagLabel(tag),
    value: tag,
  })),
)

watch(
  () => (form.value.id ? '' : form.value.title.trim()),
  (title) => {
    queueWikidataSearch(title)
  },
)

function setTags(tags: string[]) {
  form.value.tags = dedupeTags(tags).join(', ')
}

function updateTags(tags: unknown[]) {
  setTags(
    tags
      .map((tag) => {
        if (typeof tag === 'string') {
          return tag
        }

        if (tag && typeof tag === 'object' && 'value' in tag) {
          return String(tag.value)
        }

        return ''
      })
      .filter(Boolean),
  )
}

function updatePlatform(value: unknown) {
  if (typeof value === 'string') {
    form.value.platform = value
    return
  }

  if (value && typeof value === 'object' && 'value' in value) {
    form.value.platform = String(value.value)
    return
  }

  form.value.platform = ''
}

function queueWikidataSearch(title: string) {
  if (wikidataSearchTimer !== null) {
    window.clearTimeout(wikidataSearchTimer)
    wikidataSearchTimer = null
  }

  wikidataAbortController?.abort()
  wikidataAbortController = null
  wikidataSearchFailed.value = false
  wikidataSearchCompleted.value = false

  if (title.length < 3 || isOffline()) {
    wikidataSuggestions.value = []
    isSearchingWikidata.value = false
    return
  }

  wikidataSearchTimer = window.setTimeout(() => {
    wikidataSearchTimer = null
    void searchWikidataTitles(title)
  }, 450)
}

async function searchWikidataTitles(title: string) {
  if (isOffline()) {
    wikidataSuggestions.value = []
    isSearchingWikidata.value = false
    return
  }

  wikidataAbortController = new AbortController()
  isSearchingWikidata.value = true

  try {
    wikidataSuggestions.value = await searchWikidataGames(title, wikidataAbortController.signal)
    wikidataSearchCompleted.value = true
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return
    }

    wikidataSuggestions.value = []
    wikidataSearchFailed.value = true
    wikidataSearchCompleted.value = true
  } finally {
    isSearchingWikidata.value = false
  }
}

function searchCurrentTitle() {
  queueWikidataSearch(form.value.title.trim())
}

function wikidataSuggestionDetails(suggestion: WikidataGameSuggestion) {
  const description = suggestion.releaseYear
    ? suggestion.description.replace(new RegExp(`^${suggestion.releaseYear}\\s+`, 'i'), '')
    : suggestion.description

  return [
    suggestion.releaseYear,
    suggestion.developer,
    description,
  ].filter(Boolean).join(' · ')
}

async function useWikidataSuggestion(suggestion: WikidataGameSuggestion) {
  if (!form.value.id) {
    form.value.title = suggestion.title
  }
  form.value.wikidataId = suggestion.id
  wikidataSuggestions.value = []
  wikidataSearchFailed.value = false
  wikidataSearchCompleted.value = false
  wikipediaCoverSuggestion.value = null
  metadataSuggestion.value = null

  const [suggestedMetadata, coverSuggestion] = isOffline()
    ? [
        { tags: [], developer: null, publisher: null, releaseYear: null } satisfies WikidataGameMetadata,
        null,
      ]
    : await Promise.all([
        getWikidataGameMetadata(suggestion.id),
        loadWikipediaCoverSuggestion(suggestion.id),
      ])

  wikipediaCoverSuggestion.value = coverSuggestion
  metadataSuggestion.value = hasMetadataSuggestion(suggestedMetadata) ? suggestedMetadata : null
  selectedMetadataFields.value = {
    developer: Boolean(suggestedMetadata.developer && !form.value.developer.trim()),
    publisher: Boolean(suggestedMetadata.publisher && !form.value.publisher.trim()),
    releaseYear: suggestedMetadata.releaseYear !== null && !form.value.releaseYear.trim(),
    tags: suggestedMetadata.tags.length > 0,
  }
}

function hasMetadataSuggestion(metadata: WikidataGameMetadata) {
  return Boolean(
    metadata.developer
    || metadata.publisher
    || metadata.releaseYear !== null
    || metadata.tags.length > 0,
  )
}

function applyMetadataSuggestion() {
  const suggestion = metadataSuggestion.value

  if (!suggestion) {
    return
  }

  if (selectedMetadataFields.value.developer && suggestion.developer) {
    form.value.developer = suggestion.developer
  }
  if (selectedMetadataFields.value.publisher && suggestion.publisher) {
    form.value.publisher = suggestion.publisher
  }
  if (selectedMetadataFields.value.releaseYear && suggestion.releaseYear !== null) {
    form.value.releaseYear = String(suggestion.releaseYear)
  }
  if (selectedMetadataFields.value.tags && suggestion.tags.length > 0) {
    setTags([...selectedTags.value, ...suggestion.tags])
  }

  form.value.metadataReviewed = true
  metadataSuggestion.value = null
}

async function loadWikipediaCoverSuggestion(itemId: string) {
  isLoadingWikipediaCover.value = true

  try {
    return await getWikipediaCoverSuggestion(itemId)
  } finally {
    isLoadingWikipediaCover.value = false
  }
}

function useWikipediaCover() {
  const suggestion = wikipediaCoverSuggestion.value

  if (!suggestion) {
    return
  }

  form.value.coverUrl = suggestion.imageUrl
  form.value.coverSourceUrl = suggestion.imageUrl
  form.value.coverSourcePageUrl = suggestion.pageUrl
  form.value.wikipediaTitle = suggestion.articleTitle
  form.value.metadataReviewed = true
  wikipediaCoverSuggestion.value = null
}

</script>

<template>
  <section class="panel form-panel">
    <button
      v-if="form.id"
      type="button"
      class="icon-button form-back-button"
      :aria-label="t('form.cancel')"
      :title="t('form.cancel')"
      @click="emit('cancel')"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="m15 18-6-6 6-6" />
      </svg>
    </button>

    <div class="section-heading">
      <div>
        <p class="section-kicker">{{ form.id ? t('form.edit') : t('form.newEntry') }}</p>
        <h2>{{ form.id ? t('form.editGame') : t('editView.addTitle') }}</h2>
        <p v-if="form.id" class="section-helper">
          {{
            form.title
              ? t('form.updatingEntry', { title: form.title })
              : t('form.updatingFallback')
          }}
        </p>
        <p v-else class="section-helper">{{ t('form.addEntryHelper') }}</p>
      </div>
    </div>

  <form class="game-form" novalidate @submit.prevent="emit('save')">
      <div class="form-section-heading form-section-heading-with-action">
        <div>
          <p class="section-kicker">{{ t('form.gameDetails') }}</p>
          <p>{{ t('form.gameDetailsHint') }}</p>
        </div>
        <button
          v-if="form.id"
          class="mini-button metadata-assistant-action"
          type="button"
          :disabled="form.title.trim().length < 3 || isSearchingWikidata"
          @click="searchCurrentTitle"
        >
          {{ isSearchingWikidata ? t('form.wikidataSearching') : t('form.findMetadata') }}
        </button>
      </div>

      <VTextField
        v-model="form.title"
        class="form-control"
        type="text"
        :label="t('form.title')"
        :placeholder="t('form.titlePlaceholder')"
      />

      <div
        v-if="isSearchingWikidata || wikidataSearchCompleted || form.wikidataId"
        class="wikidata-suggestions"
      >
        <p class="field-hint">
          {{
            isSearchingWikidata
              ? t('form.wikidataSearching')
              : wikidataSearchFailed
                ? t('form.wikidataFailed')
                : wikidataSuggestions.length > 0
                  ? t('form.wikidataSuggestions')
                  : form.wikidataId
                    ? t('form.wikidataLinked', { id: form.wikidataId })
                    : t('form.wikidataNoMatches')
          }}
        </p>
        <div v-if="wikidataSuggestions.length > 0" class="wikidata-suggestion-list">
          <button
            v-for="suggestion in wikidataSuggestions"
            :key="suggestion.id"
            class="wikidata-suggestion"
            type="button"
            @click="useWikidataSuggestion(suggestion)"
          >
            <span>{{ suggestion.title }}</span>
            <small>{{ wikidataSuggestionDetails(suggestion) }}</small>
          </button>
        </div>
      </div>

      <div v-if="metadataSuggestion" class="metadata-review">
        <div>
          <strong>{{ t('form.metadataReviewTitle') }}</strong>
          <p class="field-hint">{{ t('form.metadataReviewHint') }}</p>
        </div>

        <label v-if="metadataSuggestion.releaseYear" class="metadata-review-row">
          <input v-model="selectedMetadataFields.releaseYear" type="checkbox" />
          <span>
            <small>{{ t('form.releaseYear') }}</small>
            <strong>{{ form.releaseYear || t('form.metadataEmpty') }} → {{ metadataSuggestion.releaseYear }}</strong>
          </span>
        </label>

        <label v-if="metadataSuggestion.developer" class="metadata-review-row">
          <input v-model="selectedMetadataFields.developer" type="checkbox" />
          <span>
            <small>{{ t('form.developer') }}</small>
            <strong>{{ form.developer || t('form.metadataEmpty') }} → {{ metadataSuggestion.developer }}</strong>
          </span>
        </label>

        <label v-if="metadataSuggestion.publisher" class="metadata-review-row">
          <input v-model="selectedMetadataFields.publisher" type="checkbox" />
          <span>
            <small>{{ t('form.publisher') }}</small>
            <strong>{{ form.publisher || t('form.metadataEmpty') }} → {{ metadataSuggestion.publisher }}</strong>
          </span>
        </label>

        <label v-if="metadataSuggestion.tags.length > 0" class="metadata-review-row">
          <input v-model="selectedMetadataFields.tags" type="checkbox" />
          <span>
            <small>{{ t('form.tags') }}</small>
            <strong>{{ t('form.metadataAddTags', { tags: metadataSuggestion.tags.join(', ') }) }}</strong>
          </span>
        </label>

        <button class="mini-button" type="button" @click="applyMetadataSuggestion">
          {{ t('form.applyMetadata') }}
        </button>
      </div>

      <div v-if="isLoadingWikipediaCover" class="metadata-cover-status field-hint">
        {{ t('form.wikipediaCoverSearching') }}
      </div>

      <div v-else-if="wikipediaCoverSuggestion" class="metadata-cover-suggestion">
        <GameCover
          :cover-url="wikipediaCoverSuggestion.imageUrl"
          :title="t('form.wikipediaCoverAlt', { title: form.title })"
        />
        <div>
          <strong>{{ t('form.wikipediaCoverSuggestion') }}</strong>
          <small>{{ wikipediaCoverSuggestion.articleTitle }}</small>
          <button class="mini-button" type="button" @click="useWikipediaCover">
            {{ t('form.useWikipediaCover') }}
          </button>
        </div>
      </div>

      <VCombobox
        class="form-control tag-combobox"
        chips
        closable-chips
        clearable
        :hint="t('form.tagsHint')"
        :items="suggestedTagOptions"
        :label="t('form.tags')"
        multiple
        persistent-hint
        :placeholder="t('form.addOwnTag')"
        :model-value="selectedTags"
        @update:model-value="updateTags"
      />

      <VExpansionPanels class="more-details-panel" variant="accordion">
        <VExpansionPanel>
          <VExpansionPanelTitle>{{ t('form.moreDetails') }}</VExpansionPanelTitle>
          <VExpansionPanelText>
            <div class="more-details-fields">
              <VTextField
                v-model="form.coverUrl"
                class="form-control"
                type="url"
                inputmode="url"
                :hint="t('form.coverUrlHint')"
                :label="t('form.coverUrl')"
                persistent-hint
                :placeholder="t('form.coverUrlPlaceholder')"
              />

              <div class="split-fields">
                <VTextField
                  v-model="form.releaseYear"
                  class="form-control"
                  type="text"
                  inputmode="numeric"
                  maxlength="4"
                  :hint="t('form.releaseYearHint')"
                  :label="t('form.releaseYear')"
                  persistent-hint
                  :placeholder="t('form.releaseYearPlaceholder')"
                />

                <VTextField
                  v-model="form.developer"
                  class="form-control"
                  type="text"
                  :hint="t('form.developerHint')"
                  :label="t('form.developer')"
                  persistent-hint
                  :placeholder="t('form.developerPlaceholder')"
                />

                <VTextField
                  v-model="form.publisher"
                  class="form-control"
                  type="text"
                  :hint="t('form.publisherHint')"
                  :label="t('form.publisher')"
                  persistent-hint
                  :placeholder="t('form.publisherPlaceholder')"
                />
              </div>
            </div>
          </VExpansionPanelText>
        </VExpansionPanel>
      </VExpansionPanels>

      <div class="form-section-heading">
        <p class="section-kicker">{{ t('form.journeyDetails') }}</p>
        <p>{{ t('form.journeyDetailsHint') }}</p>
      </div>

      <div class="split-fields">
        <VSelect
          v-model="form.status"
          class="form-control"
          :items="statusOptions"
          :label="t('form.status')"
        />

        <VTextField
          v-if="canRateCurrentStatus"
          v-model="form.rating"
          class="form-control"
          type="text"
          inputmode="numeric"
          maxlength="2"
          :disabled="!canRateCurrentStatus"
          :hint="t('form.ratingHint')"
          :label="t('form.rating')"
          persistent-hint
          :placeholder="t('form.ratingPlaceholder')"
        />
      </div>

      <div class="split-fields">
        <VTextField
          v-if="showPlayTimeField"
          v-model="form.playTimeHours"
          class="form-control"
          type="text"
          inputmode="decimal"
          :hint="t('form.playTimeHint')"
          :label="t('form.playTime')"
          persistent-hint
          :placeholder="t('form.playTimePlaceholder')"
        />

        <VCombobox
          class="form-control"
          clearable
          :hint="t('form.platformHint')"
          :items="availablePlatforms"
          :label="t('form.platform')"
          :model-value="form.platform"
          persistent-hint
          :placeholder="t('form.platformPlaceholder')"
          @update:model-value="updatePlatform"
        />

        <VSelect
          v-model="form.ownershipType"
          class="form-control"
          :hint="t('form.ownershipTypeHint')"
          :items="ownershipOptions"
          :label="t('form.ownershipType')"
          persistent-hint
        />

        <VSelect
          v-model="form.priority"
          class="form-control"
          :hint="t('form.priorityHint')"
          :items="priorityOptions"
          :label="t('form.priority')"
          persistent-hint
        />

        <VTextField
          v-if="form.status === 'finished'"
          v-model="form.finishedAt"
          class="form-control"
          type="date"
          :hint="t('form.finishedOnHint')"
          :label="t('form.finishedOn')"
          persistent-hint
        />

        <VSelect
          v-if="form.status === 'paused'"
          v-model="form.nudgeAt"
          class="form-control"
          :hint="t('form.pauseNudgeHint')"
          :items="pauseNudgeOptions"
          :label="t('form.pauseNudge')"
          persistent-hint
        />

        <div class="goty-field">
          <VCheckbox
            v-model="gotyEnabled"
            class="form-control"
            hide-details
            :label="t('form.goty')"
          />
          <VTextField
            v-if="gotyEnabled"
            v-model="form.gotyYear"
            class="form-control"
            type="text"
            inputmode="numeric"
            maxlength="4"
            :hint="t('form.gotyYearHint')"
            :label="t('form.gotyYear')"
            persistent-hint
            :placeholder="t('form.gotyYearPlaceholder')"
          />
        </div>
      </div>

      <VTextarea
        v-if="form.id"
        v-model="form.review"
        class="form-control"
        auto-grow
        max-rows="12"
        rows="4"
        :hint="t('form.reviewHint')"
        :label="t('form.review')"
        persistent-hint
        :placeholder="t('form.reviewPlaceholder')"
      />

      <div
        v-if="form.id && formatDate && (createdAt || updatedAt)"
        class="edit-meta-strip"
      >
        <span v-if="form.playTimeHours">{{ t('form.playTimeMeta', { hours: form.playTimeHours }) }}</span>
        <span v-if="createdAt">{{ t('form.addedMeta', { date: formatDate(createdAt) }) }}</span>
        <span v-if="updatedAt">{{ t('form.updatedMeta', { date: formatDate(updatedAt) }) }}</span>
      </div>

      <div class="form-actions">
        <VBtn
          class="miolog-primary-action"
          type="submit"
          color="primary"
          :disabled="isSaving"
          :loading="isSaving"
        >
          {{ form.id ? t('form.saveChanges') : t('form.addGame') }}
        </VBtn>
      </div>

      <div v-if="form.id" class="form-danger-zone">
        <VBtn type="button" variant="outlined" color="error" @click="emit('delete')">
          {{ t('form.deleteGame') }}
        </VBtn>
      </div>
    </form>
  </section>
</template>
