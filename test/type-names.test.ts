import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { Template, type ParameterNode, type TypeMap } from '../src'

/** A URL value of each type and what it gives. A type that the engine reads and this table lacks fails the first test. */
const samples = {
	string: ['a', 'a'],
	number: ['7', 7],
	boolean: ['true', true],
	array: ['a,b', ['a', 'b']],
	enum: ['a,b', ['a', 'b']],
	enums: ['a,b', ['a', 'b']],
} as const satisfies Record<string, readonly [string, TypeMap<string> | number | boolean | readonly string[]]>

test('the engine reads the types of this table, and no other', async () => {
	const source = await Bun.file(join(import.meta.dir, '../engine/template.blood')).text()
	const body = source.slice(source.indexOf('pub fn type_of'), source.indexOf('priv fn cast_of'))
	expect([...body.matchAll(/b"(\w+)"/g)].map((match) => match[1]!).sort()).toEqual(Object.keys(samples).sort())
})

test.each(Object.entries(samples))('%s is known to the values, the tree, the table and the errors', (name, [text, value]) => {
	const template = new Template(`/s?v.${name}` as string)
	expect(template.errors).toEqual([])
	expect(template.parse(`/s?v=${text}`).getSearchParams()).toEqual({ v: value })
	const type = name === 'enums' ? 'enum' : name
	expect((template.ast.root.query!.parameters[0] as ParameterNode).typeAnnotation).toMatchObject({ type: 'TypeAnnotation', name: type })
	expect(String(template.ast)).toContain(type)
	expect(new Template('/s?v.unknown' as string).errors[0]!.message).toContain(type)
})

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false

test('the inferred types match', () => {
	const checks: [Equal<TypeMap<'number'>, number>, Equal<TypeMap<'boolean'>, boolean>, Equal<TypeMap<'array'>, string[]>, Equal<TypeMap<'enum'>, string[]>] =
		[true, true, true, true]
	expect(checks).toEqual([true, true, true, true])
})
