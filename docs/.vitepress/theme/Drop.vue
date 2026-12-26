<script setup lang="ts">
import { useBlood } from './blood'

/** `on` and `off` are what the drop says before and after it is pressed. */
defineProps<{ on: string, off: string, hidden?: boolean }>()
const { bleeding, toggle } = useBlood()
</script>

<template>
	<button type="button" class="drop" :aria-pressed="bleeding" :aria-label="hidden ? (bleeding ? off : on) : undefined" :title="hidden ? (bleeding ? off : on) : undefined" @click="toggle">
		<svg viewBox="344 288 336 463" aria-hidden="true">
			<path class="fall" d="M494.75 307.37a20 20 0 0 1 34.5 0L648.24 509.99a158 158 0 1 1-272.48 0Z" />
			<path class="heart" d="M494.75 307.37a20 20 0 0 1 34.5 0L648.24 509.99a158 158 0 1 1-272.48 0Z" />
		</svg>
		<slot><span v-if="!hidden">{{ bleeding ? off : on }}</span></slot>
	</button>
</template>

<style scoped>
.drop {
	display: inline-flex;
	align-items: center;
	gap: 0.5em;
	min-height: 40px;
	font-weight: 600;
	color: inherit;
}

svg {
	overflow: visible;
	flex: none;
	width: 0.95em;
	height: 1.3em;
	fill: #dc1f3a;
}

path {
	transform-box: fill-box;
	transform-origin: 50% 65%;
}

.heart {
	animation: beat 1.5s ease-in-out infinite;
}

.fall {
	transform: scale(0);
	animation: fall 4.5s ease-in infinite;
}

span {
	text-decoration: underline 2px #dc1f3a;
	text-underline-offset: 5px;
}

.drop:hover .heart {
	animation-duration: 0.6s;
}

.drop:hover .fall {
	animation-duration: 1.2s;
}

.drop:active svg {
	transform: scale(1.35);
}

@keyframes beat {
	0%, 45%, 100% { transform: none; }
	12% { transform: scale(1.22); }
	22% { transform: scale(0.96); }
	32% { transform: scale(1.14); }
}

@keyframes fall {
	0%, 55% { opacity: 1; transform: translateY(20%) scale(0.2); }
	68% { opacity: 1; transform: translateY(75%) scale(0.36, 0.46); }
	96% { opacity: 1; }
	100% { opacity: 0; transform: translateY(330%) scale(0.3, 0.42); }
}

/* Once it is pressed, it has nothing left to ask for. Outside the home page, it does not distract from the text. */
:is([aria-pressed='true'], .calm) :is(.heart, .fall) {
	animation: none;
}

@media (prefers-reduced-motion: reduce) {
	.heart,
	.fall {
		animation: none;
	}
}
</style>
