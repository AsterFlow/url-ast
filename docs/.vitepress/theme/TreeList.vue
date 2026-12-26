<script setup lang="ts">
import type { Branch } from './evaluate'

defineProps<{ branches: Branch[], optional: string }>()
</script>

<template>
	<ul class="tree-list">
		<li v-for="(branch, index) in branches" :key="index" :data-part="branch.part">
			<code>{{ branch.text }}</code>
			<span>{{ branch.kind }}<template v-if="branch.type">, {{ branch.type }}</template><template v-if="branch.optional">, {{ optional }}</template></span>
			<TreeList v-if="branch.body.length" :branches="branch.body" :optional="optional" />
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
	color: var(--part, var(--vp-c-text-1));
	overflow-wrap: anywhere;
}

span {
	display: block;
	font-size: 0.875rem;
	color: var(--vp-c-text-2);
}
</style>
