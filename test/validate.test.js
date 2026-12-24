import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  toMainClass,
  toPackagePath,
  validateJavaPackage,
  validateJavaVersion,
  validateMcVersion,
  validateProjectName,
} from '../lib/validate.js'
import { assertSupportedTarget } from '../lib/support-policy.js'

test('validateProjectName accepts kebab-case and rejects others', () => {
  assert.equal(validateProjectName('my-mod'), 'my-mod')
  assert.throws(() => validateProjectName('MyPlugin'), /invalid project name/)
  assert.throws(() => validateProjectName('my_mod'), /invalid project name/)
  assert.throws(() => validateProjectName('-leading'), /invalid project name/)
})

test('validateJavaPackage accepts dot-separated identifiers and rejects keywords', () => {
  assert.equal(validateJavaPackage('com.example.my_mod'), 'com.example.my_mod')
  assert.throws(() => validateJavaPackage('com.Example.x'), /invalid Java package/)
  assert.throws(() => validateJavaPackage('com.class.x'), /Java keyword/)
  assert.throws(() => validateJavaPackage('com..x'), /invalid Java package/)
})

test('validateMcVersion accepts 26.3+ full, line, and x forms', () => {
  assert.equal(validateMcVersion('26.3'), '26.3')
  assert.equal(validateMcVersion('26.4'), '26.4')
  assert.equal(validateMcVersion('26.4.1'), '26.4.1')
  assert.equal(validateMcVersion('26.4.x'), '26.4.x')
  assert.throws(() => validateMcVersion('26.4.1.2'), /invalid Minecraft version/)
  assert.throws(() => validateMcVersion('latest'), /invalid Minecraft version/)
})

test('the support floor is enforced by the shared policy check', () => {
  assert.doesNotThrow(() => assertSupportedTarget('fabric', '26.3'))
  assert.doesNotThrow(() => assertSupportedTarget('fabric', '26.10'))
  assert.throws(() => assertSupportedTarget('fabric', '26.2'), /only fabric and Minecraft 26\.3\+/)
  assert.throws(() => assertSupportedTarget('fabric', '26.x'), /only fabric and Minecraft 26\.3\+/)
  assert.throws(() => assertSupportedTarget('forge', '26.4'), /unsupported platform/)
})

test('validateJavaVersion only accepts Java 25 for this fork', () => {
  assert.equal(validateJavaVersion(25), 25)
  for (const version of [8, 17, 21, 24, 26]) {
    assert.throws(() => validateJavaVersion(version), /Minecraft 26\.3\+ Fabric mods use Java 25/)
  }
})

test('toMainClass and toPackagePath convert names', () => {
  assert.equal(toMainClass('my-mod'), 'MyMod')
  assert.equal(toMainClass('a-b-c'), 'ABC')
  assert.equal(toPackagePath('com.example.x'), 'com/example/x')
})
