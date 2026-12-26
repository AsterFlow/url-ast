<script setup lang="ts">
import { useData } from 'vitepress'
import DefaultTheme from 'vitepress/theme-without-fonts'
import Drop from './Drop.vue'
import HomePage from './HomePage.vue'

const { frontmatter, lang } = useData()
</script>

<template>
	<DefaultTheme.Layout>
		<template #nav-bar-content-after>
			<Drop class="drain" :class="{ calm: !frontmatter.home }" hidden v-bind="lang === 'pt-BR' ? { on: 'Ligar o modo Blood', off: 'Desligar o modo Blood' } : { on: 'Turn on the Blood style', off: 'Turn off the Blood style' }" />
		</template>
		<template #home-hero-before>
			<HomePage v-if="frontmatter.home" v-bind="frontmatter.home" :locale="lang" />
		</template>
	</DefaultTheme.Layout>
	<svg width="0" height="0" style="position: absolute" aria-hidden="true">
		<filter id="blood-ink" x="-6%" y="-12%" width="112%" height="124%">
			<feTurbulence type="fractalNoise" baseFrequency="0.045 0.09" numOctaves="2" seed="3" result="noise" />
			<feDisplacementMap in="SourceGraphic" in2="noise" scale="2.6" xChannelSelector="R" yChannelSelector="G" />
		</filter>
	</svg>
</template>

<style scoped>
.drain {
	justify-content: center;
	width: 40px;
	margin-left: 8px;
	font-size: 1.125rem;
}
</style>
