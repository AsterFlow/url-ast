<script setup lang="ts">
import type { Branch } from './evaluate'
import type { Texts } from './texts'

defineProps<{ branches: Branch[], texts: Texts }>()
</script>

<template>
	<ul class="tree-list">
		<li v-for="(branch, index) in branches" :key="index">
			<code>{{ branch.text }}</code>
			<span><template v-if="branch.field">{{ branch.field }}: </template>{{ branch.kind }}<template v-if="branch.name">, {{ branch.name }}</template><template v-if="branch.optional">, {{ texts.optional }}</template><template v-if="branch.catchAll">, {{ texts.catchAll }}</template></span>
			<TreeList v-if="branch.body.length" :branches="branch.body" :texts="texts" />
		</li>
	</ul>
</template>

<style scoped>
.vp-doc .tree-list {
	margin: 0;
	padding: 0;
	list-style: none;
}

.vp-doc .tree-list .tree-list {
	margin-left: 6px;
	padding-left: 14px;
	border-left: 1px solid var(--vp-c-border);
}

.vp-doc li {
	margin: 0;
	padding: 5px 0;
	line-height: 1.4;
}

.vp-doc li code {
	padding: 0;
	background: none;
	font-size: 0.9375rem;
	font-weight: 700;
	color: var(--vp-c-text-1);
	overflow-wrap: anywhere;
}

span {
	display: block;
	font-size: 0.875rem;
	color: var(--vp-c-text-2);
}
</style>
