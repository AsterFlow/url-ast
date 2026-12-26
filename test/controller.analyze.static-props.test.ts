// tests/analyze.static-props.test.ts

import { expect, describe, it } from 'bun:test'
import { Analyze } from '../src'

describe('Controller: Analyze (Static Props)', () => {
  describe('getStaticProps()', () => {
    it('should return an empty object if no base parser is provided', () => {
      const analyzer = new Analyze('/users/123')
      expect(analyzer.getStaticProps()).toEqual({})
    })

    it('should extract a standard dynamic parameter `[id]`', () => {
      const template = new Analyze('/users/[id]')
      const instance = new Analyze('/users/abc-987', template)
      expect(instance.getStaticProps()).toEqual({ id: 'abc-987' })
    })

    it('should extract multiple dynamic parameters', () => {
      const template = new Analyze('/orgs/[orgId]/users/[userId]')
      const instance = new Analyze('/orgs/bun-dev/users/42', template)
      expect(instance.getStaticProps()).toEqual({ orgId: 'bun-dev', userId: '42' })
    })

    it('should extract a catch-all parameter `[...slug]`', () => {
      const template = new Analyze('/files/[...slug]')
      const instance = new Analyze('/files/documents/2024/report.pdf', template)
      expect(instance.getStaticProps()).toEqual({ slug: ['documents', '2024', 'report.pdf'] })
    })

    it('should extract a catch-all with a static suffix', () => {
      const template = new Analyze('/docs/[...path]/view')
      const instance = new Analyze('/docs/guides/testing/intro/view', template)
      expect(instance.getStaticProps()).toEqual({ path: ['guides', 'testing', 'intro'] })
    })

    it.each([
      ['/:org/*', '/acme/files/a', { org: 'acme' }],
      ['/:org/*', '/acme', {}],
      ['/:org/v*', '/acme/v1/a', { org: 'acme' }],
      ['/:org/v*', '/acme/w1', {}],
      ['/:org/caf%C3%A9*', '/acme/caf%c3%a9s', { org: 'acme' }],
      ['/:org/%2A', '/acme/files', {}],
      ['/:org/%2A', '/acme/*', { org: 'acme' }]
    ])('should accept the rest of the path for the wildcard of %s on %s', (template, url, props) => {
      expect(new Analyze(url, new Analyze(template)).getStaticProps()).toEqual(props)
    })

    it('should return an empty object for a non-matching static path part', () => {
      const template = new Analyze('/admin/[id]')
      const instance = new Analyze('/users/123', template)
      expect(instance.getStaticProps()).toEqual({})
    })

    it('should return an empty object for a non-matching path length', () => {
      const template = new Analyze('/users/[id]/settings')
      const instance = new Analyze('/users/123', template)
      expect(instance.getStaticProps()).toEqual({})
    })

    it('should handle getStaticProps branches for catch-all', () => {
      const template = new Analyze('/[...slug]')
      const instance = new Analyze('/a/b/c', template)
      expect(instance.getStaticProps()).toEqual({ slug: ['a', 'b', 'c'] })

      const template2 = new Analyze('/[id]')
      const instance2 = new Analyze('/a/b', template2) // length mismatch
      expect(instance2.getStaticProps()).toEqual({})
    })

    it('should extract catch-all and extra segments', () => {
      const template = new Analyze('/docs/[...slug]/edit')
      const instance = new Analyze('/docs/a/b/edit', template)
      expect(instance.getStaticProps()).toEqual({ slug: ['a', 'b'] })
    })

    it('should decode Latin characters in dynamic segments', () => {
      const template = new Analyze('/cidade/[nome]')
      const instance = new Analyze('/cidade/S%C3%A3o%20Paulo', template)
      expect(instance.getStaticProps()).toEqual({ nome: 'São Paulo' })
    })

    it('should decode CJK characters in dynamic segments', () => {
      const template = new Analyze('/user/[name]')
      const instance = new Analyze('/user/%E4%BD%A0%E5%A5%BD', template)
      expect(instance.getStaticProps()).toEqual({ name: '你好' })
    })

    it('should decode Cyrillic characters in dynamic segments', () => {
      const template = new Analyze('/city/[name]')
      const instance = new Analyze('/city/%D0%9C%D0%BE%D1%81%D0%BA%D0%B2%D0%B0', template)
      expect(instance.getStaticProps()).toEqual({ name: 'Москва' })
    })

    it('should decode Latin characters in catch-all segments', () => {
      const template = new Analyze('/files/[...path]')
      const instance = new Analyze('/files/caf%C3%A9/a%C3%A7%C3%A3o', template)
      expect(instance.getStaticProps()).toEqual({ path: ['café', 'ação'] })
    })

    it('should decode emoji in dynamic segments', () => {
      const template = new Analyze('/reaction/[emoji]')
      const instance = new Analyze('/reaction/%F0%9F%8E%89', template)
      expect(instance.getStaticProps()).toEqual({ emoji: '🎉' })
    })

    it('should match static segments with encoded characters', () => {
      const template = new Analyze('/caf%C3%A9/[id]')
      const instance = new Analyze('/caf%C3%A9/123', template)
      expect(instance.getStaticProps()).toEqual({ id: '123' })
    })
  })
})
