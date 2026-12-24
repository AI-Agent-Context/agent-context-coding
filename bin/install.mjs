#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npmRequire = createRequire(import.meta.url);
const contextFile = 'CODING_CONTEXT.md';

function lstatOrNull(file) {
  try {
    return fs.lstatSync(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function regularFile(file) {
  const stat = lstatOrNull(file);
  if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error('Expected a regular packaged file: ' + file);
  }
  return stat;
}

function walkFiles(directory, relative = '') {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    const stat = fs.lstatSync(fullPath);
    if (stat.isSymbolicLink()) throw new Error('Packaged sources cannot contain symbolic links: ' + fullPath);
    const childRelative = path.join(relative, entry.name);
    if (stat.isDirectory()) {
      files.push(...walkFiles(fullPath, childRelative));
    } else if (stat.isFile()) {
      files.push({ source: fullPath, relative: childRelative });
    } else {
      throw new Error('Unsupported packaged source type: ' + fullPath);
    }
  }
  return files;
}

function getContextFiles() {
  const contextSource = path.join(packageRoot, contextFile);
  regularFile(contextSource);
  return [{ name: contextFile, source: contextSource }];
}

function getCoreInstaller() {
  let installer;
  try {
    installer = npmRequire.resolve('@ai-agent-context/agent-context-core/installer');
  } catch {
    throw new Error('Required Core dependency is unavailable. Install this package from the GitHub repository with npm so dependencies can be fetched.');
  }
  regularFile(installer);
  return installer;
}

function installCore(cwd) {
  const installer = getCoreInstaller();
  const result = spawnSync(process.execPath, [installer, '--project'], { cwd, stdio: 'inherit' });
  if (result.error) throw new Error('Could not run the Core project installer: ' + result.error.message);
  if (result.signal) {
    const error = new Error('Core project installation was interrupted by ' + result.signal + '.');
    error.coreInterrupted = true;
    throw error;
  }
  return result.status ?? 1;
}

function getSkills() {
  const root = path.join(packageRoot, 'skills');
  const stat = lstatOrNull(root);
  if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error('Skills root must be a regular packaged directory: ' + root);
  }

  const groups = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^[a-zA-Z0-9_-]+$/.test(entry.name)) {
      throw new Error('Invalid skill directory: ' + entry.name);
    }
    const skillDirectory = path.join(root, entry.name);
    const files = walkFiles(skillDirectory);
    if (!files.some(file => file.relative === 'SKILL.md')) {
      throw new Error('Skill is missing SKILL.md: ' + entry.name);
    }
    groups.push({ name: entry.name, files });
  }
  return groups;
}

function ensureSafeDirectoryPath(directory, cwd) {
  const relative = path.relative(cwd, directory);
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new Error('Destination escapes the current project: ' + directory);
  }

  let current = cwd;
  for (const part of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    const stat = lstatOrNull(current);
    if (stat && (stat.isSymbolicLink() || !stat.isDirectory())) {
      throw new Error('Destination path must contain only regular directories: ' + current);
    }
  }
}

function parseTarget(args) {
  if (args.length === 0) return 'codex';
  if (args.length !== 2 || args[0] !== '--target' || !['codex', 'portable'].includes(args[1])) {
    throw new Error('Use --target codex or --target portable.');
  }
  return args[1];
}

function main(args = process.argv.slice(2)) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log('Usage: agent-context-coding [--target codex|portable]');
    console.log('Runs the Core dependency installer with --project, which installs Core files and initializes missing shared profile files under ~/.agents/profile/.');
    console.log('Then installs the coding context and coding skills into the current project.');
    console.log('Default coding skill destination: .agents/skills; --target portable uses skills/. Core skill paths stay unchanged.');
    return 0;
  }

  const target = parseTarget(args);
  const cwd = process.cwd();
  const contextFiles = getContextFiles();
  const skills = getSkills();
  const skillsDestinationRoot = path.resolve(cwd, ...(target === 'codex' ? ['.agents', 'skills'] : ['skills']));
  ensureSafeDirectoryPath(skillsDestinationRoot, cwd);

  const plan = [];
  const codingDestinations = [];
  for (const context of contextFiles) {
    const destination = path.join(cwd, context.name);
    const existing = lstatOrNull(destination);
    if (existing) {
      if (existing.isSymbolicLink() || !existing.isFile()) throw new Error('Context destination must be a regular file: ' + destination);
      if (fs.readFileSync(context.source).equals(fs.readFileSync(destination))) {
        console.log('Reusing identical existing coding context: ' + destination);
        codingDestinations.push({ source: context.source, destination, expected: fs.readFileSync(destination) });
        continue;
      }
      throw new Error('Destination already exists with different content; will not overwrite: ' + destination);
    }
    plan.push({ source: context.source, destination, label: context.name });
    codingDestinations.push({ source: context.source, destination, expected: null });
  }

  for (const skill of skills) {
    for (const file of skill.files) {
      const fileDestination = path.resolve(skillsDestinationRoot, skill.name, file.relative);
      const relative = path.relative(skillsDestinationRoot, fileDestination);
      if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
        throw new Error('Skill source escapes destination: ' + file.relative);
      }
      ensureSafeDirectoryPath(path.dirname(fileDestination), cwd);
      const existing = lstatOrNull(fileDestination);
      if (existing) {
        if (existing.isSymbolicLink() || !existing.isFile()) throw new Error('Skill destination must be a regular file: ' + fileDestination);
        if (fs.readFileSync(file.source).equals(fs.readFileSync(fileDestination))) {
          console.log('Reusing identical coding skill file: ' + path.relative(cwd, fileDestination));
          codingDestinations.push({ source: file.source, destination: fileDestination, expected: fs.readFileSync(fileDestination) });
          continue;
        }
        throw new Error('Skill destination already exists with different content; will not overwrite: ' + fileDestination);
      }
      plan.push({ source: file.source, destination: fileDestination, label: skill.name + '/' + file.relative });
      codingDestinations.push({ source: file.source, destination: fileDestination, expected: null });
    }
  }

  console.log('Preflight passed for the coding context and ' + skills.length + ' skill(s).');
  const coreStatus = installCore(cwd);
  if (coreStatus !== 0) {
    console.error('Core project installation did not complete; no coding files were written. Check any Core files it may have installed before retrying.');
    return coreStatus;
  }

  for (const item of codingDestinations) {
    ensureSafeDirectoryPath(path.dirname(item.destination), cwd);
    const existing = lstatOrNull(item.destination);
    if (item.expected === null) {
      if (existing) throw new Error('Coding destination appeared while Core was running: ' + item.destination);
    } else if (!existing || existing.isSymbolicLink() || !existing.isFile()
      || !fs.readFileSync(item.destination).equals(item.expected)) {
      throw new Error('Coding destination changed while Core was running: ' + item.destination);
    }
  }

  console.log('Installing coding context and skill files:');
  for (const item of plan) console.log('  ' + item.label + ' -> ' + item.destination);

  const installed = [];
  try {
    for (const item of plan) {
      regularFile(item.source);
      fs.mkdirSync(path.dirname(item.destination), { recursive: true });
      fs.copyFileSync(item.source, item.destination, fs.constants.COPYFILE_EXCL);
      installed.push(item.destination);
    }
  } catch (error) {
    console.error('Error: ' + error.message);
    if (installed.length) console.error('Partial install; inspect these files before retrying:\n' + installed.join('\n'));
    else console.error('No coding files were written.');
    return 1;
  }

  console.log('Installation complete. Load GLOBAL_WORKING_CONTEXT.md and CODING_CONTEXT.md manually at the start of each session.');
  return 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = main();
  } catch (error) {
    console.error('Error: ' + error.message);
    if (error.coreInterrupted) {
      console.error('Core installation was interrupted; Core may have written files. No coding files were written.');
    } else {
      console.error('No coding files were written.');
    }
    process.exitCode = 1;
  }
}
