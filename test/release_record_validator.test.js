import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyReleaseRecord } from '../tooling/verify_release_record.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workspaceRoot = path.resolve(__dirname, '..');

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);
const HASH_C = 'c'.repeat(64);
const HASH_PREV = '9'.repeat(64);
const SHA_FEAT = '1'.repeat(40);
const SHA_MAIN = '2'.repeat(40);
const TREE_MATCH = '3'.repeat(40);
const TREE_DIFF = '4'.repeat(40);

function makeDraftRecord() {
  return {
    schemaVersion: 'bgde-release-record/1.0',
    recordTier: 'PUBLIC_SAFE',
    releaseId: 'BGDE-REL-2026-001',
    riskTier: 'T2_STANDARD',
    releaseScope: 'ORDINARY_ASTRO_WEBSITE',
    lifecycleState: 'DRAFT',
    stateHistory: [
      { state: 'DRAFT', timestampUtc: '2026-11-28T12:00:00Z', actor: 'Frank Duru' },
    ],
    createdAtUtc: '2026-11-28T12:00:00Z',
    updatedAtUtc: null,
    source: {
      repository: 'BGA360/bridgenta-portfolio',
      featureBranch: 'feat/synthetic-release',
      featureHeadSha: SHA_FEAT,
      pullRequestNumber: 901,
      mainSquashSha: null,
      featureTreeSha: null,
      mainTreeSha: null,
      sourceTreeEquivalent: null,
      reStagedAfterMerge: false,
    },
    governance: {
      applicableFrameworks: ['BGCF', 'BECC', 'PRAG', 'M5'],
      requiresFormalBpgaRag: false,
      bpgaCertified: false,
      bpgaRefs: null,
      reviewSignOff: {
        author: 'BGA360',
        approver: null,
        reviewIndependence: 'PENDING',
        approvedCommitSha: null,
        protectMainBypassed: false,
      },
    },
    ciVerification: {
      deployWorkflowRunUrl: null,
      requiredChecks: {
        build: 'PENDING',
        pragValidationGate: 'PENDING',
        postgresCi: 'PENDING',
        failureRecoveryCi: 'PENDING',
      },
      auxiliaryChecks: {
        m5Shadow: 'PENDING',
        m5Retain: 'PENDING',
        githubPagesDeploy: 'SKIPPED',
      },
    },
    staging: null,
    productionArtifact: null,
    ownerAuthorization: null,
    productionDeployment: null,
    postDeploymentVerification: null,
    rollback: {
      previousReleaseId: 'BGDE-005C-PROD-017',
      previousPackageRootSha256: HASH_PREV,
      archiveReferenceId: 'ARCHIVE-BGDE-005C-PROD-017',
      preDeploySnapshotVerified: false,
    },
    rollbackExecution: null,
    residualRisksAndLimitations: [],
    finalDisposition: null,
  };
}

function makeAuthorizedRecord() {
  const rec = makeDraftRecord();
  rec.lifecycleState = 'AUTHORIZED';
  rec.stateHistory.push(
    { state: 'VALIDATED', timestampUtc: '2026-11-28T12:10:00Z', actor: 'GitHub Actions' },
    { state: 'STAGING_ACCEPTED', timestampUtc: '2026-11-28T12:20:00Z', actor: 'Frank Duru' },
    { state: 'AUTHORIZED', timestampUtc: '2026-11-28T12:30:00Z', actor: 'Frank Duru' }
  );
  rec.source.mainSquashSha = SHA_MAIN;
  rec.source.featureTreeSha = TREE_MATCH;
  rec.source.mainTreeSha = TREE_MATCH;
  rec.source.sourceTreeEquivalent = true;
  rec.governance.reviewSignOff = {
    author: 'BGA360',
    approver: 'Bridmation',
    reviewIndependence: 'NON_INDEPENDENT_OWNER_SIGNOFF',
    approvedCommitSha: SHA_FEAT,
    protectMainBypassed: false,
  };
  rec.ciVerification = {
    deployWorkflowRunUrl: 'https://github.com/BGA360/bridgenta-portfolio/actions/runs/999999999',
    requiredChecks: {
      build: 'PASS',
      pragValidationGate: 'PASS',
      postgresCi: 'PASS',
      failureRecoveryCi: 'PASS',
    },
    auxiliaryChecks: {
      m5Shadow: 'PASS',
      m5Retain: 'PASS',
      githubPagesDeploy: 'SKIPPED',
    },
  };
  rec.staging = {
    targetUrl: 'https://bridgenta.com',
    stratoDirectory: '/bga/staging',
    basicAuthPreserved: true,
    stagingManifestSha256: HASH_A,
    stagingPackageRootSha256: HASH_B,
    postUploadSnapshotVerified: true,
    acceptedBy: 'Frank Duru',
    acceptedAtUtc: '2026-11-28T12:20:00Z',
  };
  rec.productionArtifact = {
    targetUrl: 'https://bridgenta.de',
    stratoDirectory: '/bga/production_de',
    packagerScript: 'tooling/package_strato_production.mjs',
    swRetirementProfile: 'transition-retirement-enabled',
    fileCount: 115,
    totalBytes: 7612893,
    integrityProofType: 'SHA256_HASH_MANIFEST',
    manifestSha256: HASH_A,
    packageRootSha256: HASH_C,
    verifyOnlyPassed: true,
    cryptographicSignature: null,
  };
  rec.ownerAuthorization = {
    decision: 'AUTHORIZED',
    authorizedBy: 'Frank Duru',
    authorizedAtUtc: '2026-11-28T12:30:00Z',
    approvedPackageRootSha256: HASH_C,
    dnsSslEmailChangesAuthorized: false,
    satisfiesFormalBpgaRag: false,
    conditions: [],
  };
  rec.rollback.preDeploySnapshotVerified = true;
  return rec;
}

function makeAcceptedRecord({ withLimitations = false } = {}) {
  const rec = makeAuthorizedRecord();
  const terminal = withLimitations ? 'RELEASE_ACCEPTED_WITH_LIMITATIONS' : 'RELEASE_ACCEPTED';
  rec.lifecycleState = terminal;
  rec.stateHistory.push(
    { state: 'DEPLOYED_PENDING_VERIFICATION', timestampUtc: '2026-11-28T12:40:00Z', actor: 'Frank Duru' },
    { state: terminal, timestampUtc: '2026-11-28T12:50:00Z', actor: 'Frank Duru' }
  );
  rec.productionDeployment = {
    transferMethod: 'OWNER_MANUAL_SFTP_CHROOTED',
    deployedAtUtc: '2026-11-28T12:40:00Z',
    postUploadSnapshotVerified: true,
    matchedFiles: 115,
    missingOrUnexpectedFiles: 0,
  };
  rec.postDeploymentVerification = {
    verificationScope: 'STANDARD_T2',
    canonicalRedirectsVerified: true,
    privacyZeroStorageVerified: true,
    legalPagesVerified: true,
    consoleErrors: 0,
    verifiedAtUtc: '2026-11-28T12:50:00Z',
  };
  if (withLimitations) {
    rec.ownerAuthorization.decision = 'AUTHORIZED_WITH_OBSERVATIONS';
    rec.residualRisksAndLimitations = [
      'Safari/WebKit offline SW retirement residual risk accepted by owner.',
    ];
  }
  rec.finalDisposition = terminal;
  return rec;
}

test('BGDE-OPS-001C Canonical Release Record Validator Suite', async (t) => {
  await t.test('0. Public template file validates cleanly as DRAFT', () => {
    const tplPath = path.join(
      workspaceRoot,
      'stewardship',
      'releases',
      'templates',
      'release-record.public.template.json'
    );
    const tpl = JSON.parse(fs.readFileSync(tplPath, 'utf8'));
    const res = verifyReleaseRecord(tpl);
    assert.strictEqual(res.structuralValidity, 'PASS', JSON.stringify(res.errors));
    assert.strictEqual(res.externalEvidence.ciEvidenceCheck, 'UNVERIFIED');
  });

  await t.test('1. Valid draft release record passes structural validation', () => {
    const res = verifyReleaseRecord(makeDraftRecord());
    assert.strictEqual(res.structuralValidity, 'PASS', JSON.stringify(res.errors));
    assert.strictEqual(res.errors.length, 0);
  });

  await t.test('2. Valid authorized release record passes structural validation', () => {
    const res = verifyReleaseRecord(makeAuthorizedRecord());
    assert.strictEqual(res.structuralValidity, 'PASS', JSON.stringify(res.errors));
  });

  await t.test('3. Valid accepted release record passes structural validation', () => {
    const res = verifyReleaseRecord(makeAcceptedRecord());
    assert.strictEqual(res.structuralValidity, 'PASS', JSON.stringify(res.errors));
  });

  await t.test('4. Missing owner authorization fails AUTHORIZED state', () => {
    const rec = makeAuthorizedRecord();
    rec.ownerAuthorization = null;
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_MISSING_OWNER_AUTH'));
  });

  await t.test('5. Incorrect or mismatched SHA-256 digest fails (both in-record and vs local manifest)', () => {
    const rec = makeAuthorizedRecord();
    rec.ownerAuthorization.approvedPackageRootSha256 = 'f'.repeat(64);
    const res1 = verifyReleaseRecord(rec);
    assert.strictEqual(res1.structuralValidity, 'FAIL');
    assert.ok(res1.errors.some((e) => e.code === 'ERR_DIGEST_MISMATCH'));

    // Also test against a local synthetic manifest file
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bgde-rel-manifest-'));
    try {
      const manifestObj = { packageSummary: { packageRootSha256: HASH_C } };
      const manifestStr = JSON.stringify(manifestObj, null, 2);
      const manifestFile = path.join(tmpDir, 'production-artifact-manifest.json');
      fs.writeFileSync(manifestFile, manifestStr, 'utf8');
      const actualManifestSha = crypto.createHash('sha256').update(Buffer.from(manifestStr, 'utf8')).digest('hex');

      const recGood = makeAuthorizedRecord();
      recGood.productionArtifact.manifestSha256 = actualManifestSha;
      const resPass = verifyReleaseRecord(recGood, { manifestPath: manifestFile });
      assert.strictEqual(resPass.structuralValidity, 'PASS', JSON.stringify(resPass.errors));
      assert.strictEqual(resPass.externalEvidence.manifestCheck, 'VERIFIED');

      const recBad = makeAuthorizedRecord();
      recBad.productionArtifact.manifestSha256 = 'e'.repeat(64);
      const resMismatch = verifyReleaseRecord(recBad, { manifestPath: manifestFile });
      assert.strictEqual(resMismatch.structuralValidity, 'FAIL');
      assert.strictEqual(resMismatch.externalEvidence.manifestCheck, 'MISMATCH');
      assert.ok(resMismatch.errors.some((e) => e.code === 'ERR_DIGEST_MISMATCH'));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  await t.test('6. Invalid source-tree equivalence claim fails', () => {
    const rec = makeAuthorizedRecord();
    rec.source.mainTreeSha = TREE_DIFF;
    rec.source.sourceTreeEquivalent = true;
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_TREE_EQUIVALENCE'));
  });

  await t.test('7. Invalid lifecycle transition fails', () => {
    const rec = makeAuthorizedRecord();
    rec.stateHistory = [
      { state: 'DRAFT', timestampUtc: '2026-11-28T12:00:00Z', actor: 'Frank Duru' },
      { state: 'AUTHORIZED', timestampUtc: '2026-11-28T12:30:00Z', actor: 'Frank Duru' },
    ];
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_INVALID_TRANSITION'));
  });

  await t.test('8. Claimed deployment without deployment evidence fails', () => {
    const rec = makeAuthorizedRecord();
    rec.lifecycleState = 'DEPLOYED_PENDING_VERIFICATION';
    rec.stateHistory.push({
      state: 'DEPLOYED_PENDING_VERIFICATION',
      timestampUtc: '2026-11-28T12:40:00Z',
      actor: 'Frank Duru',
    });
    rec.productionDeployment = null;
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_DEPLOYMENT_EVIDENCE'));
  });

  await t.test('9. Claimed acceptance without verification evidence fails', () => {
    const rec = makeAcceptedRecord();
    rec.postDeploymentVerification = null;
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_VERIFICATION_EVIDENCE'));
  });

  await t.test('10. EPPS release missing required BPGA ERR/RAG references fails (and procedural owner auth cannot satisfy RAG)', () => {
    const rec = makeAuthorizedRecord();
    rec.releaseScope = 'EPPS_INCLUDED_WEBSITE';
    rec.governance.requiresFormalBpgaRag = true;
    rec.governance.bpgaRefs = null;
    const resMissing = verifyReleaseRecord(rec);
    assert.strictEqual(resMissing.structuralValidity, 'FAIL');
    assert.ok(resMissing.errors.some((e) => e.code === 'ERR_MISSING_BPGA_REFS'));

    // Also verify procedural owner authorization claiming satisfiesFormalBpgaRag=true is rejected
    const recMisclass = makeAuthorizedRecord();
    recMisclass.ownerAuthorization.satisfiesFormalBpgaRag = true;
    const resMisclass = verifyReleaseRecord(recMisclass);
    assert.strictEqual(resMisclass.structuralValidity, 'FAIL');
    assert.ok(resMisclass.errors.some((e) => e.code === 'ERR_BPGA_MISCLASSIFICATION'));
  });

  await t.test('11. Unsupported cryptographic signature claim fails', () => {
    const rec = makeAuthorizedRecord();
    rec.productionArtifact.cryptographicSignature = 'synthetic-fake-gpg-sig';
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_UNSUPPORTED_SIGNATURE'));
  });

  await t.test('12. Public record containing token, local path, or prohibited private metadata fails', () => {
    const recToken = makeDraftRecord();
    recToken.stateHistory[0].note = 'Leaked synthetic token ghp_1234567890abcdefghij123456';
    const resToken = verifyReleaseRecord(recToken);
    assert.strictEqual(resToken.structuralValidity, 'FAIL');
    assert.ok(resToken.errors.some((e) => e.code === 'ERR_PUBLIC_DISCLOSURE'));

    const recPath = makeDraftRecord();
    recPath.stateHistory[0].note = 'Backed up to C:\\Users\\owner\\backups\\release';
    const resPath = verifyReleaseRecord(recPath);
    assert.strictEqual(resPath.structuralValidity, 'FAIL');
    assert.ok(resPath.errors.some((e) => e.code === 'ERR_PUBLIC_DISCLOSURE'));

    const recSftp = makeDraftRecord();
    recSftp.stateHistory[0].note = 'Uploaded via sftp://ssh.strato.de/bga/production_de';
    const resSftp = verifyReleaseRecord(recSftp);
    assert.strictEqual(resSftp.structuralValidity, 'FAIL');
    assert.ok(resSftp.errors.some((e) => e.code === 'ERR_PUBLIC_DISCLOSURE'));
  });

  await t.test('13. Missing external evidence is classified as UNVERIFIED, never PASS', () => {
    const rec = makeAcceptedRecord();
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'PASS', JSON.stringify(res.errors));
    assert.strictEqual(res.externalEvidence.manifestCheck, 'UNVERIFIED');
    assert.strictEqual(res.externalEvidence.gitTreeCheck, 'UNVERIFIED');
    assert.strictEqual(res.externalEvidence.ciEvidenceCheck, 'UNVERIFIED');
  });

  await t.test('14. Valid owner-authorized release with documented residual limitations passes', () => {
    const rec = makeAcceptedRecord({ withLimitations: true });
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'PASS', JSON.stringify(res.errors));
    assert.strictEqual(rec.finalDisposition, 'RELEASE_ACCEPTED_WITH_LIMITATIONS');
  });

  await t.test('15. Rollback governance requires explicit sourceCodeDisposition and forbids automatic Git revert', () => {
    const rec = makeAcceptedRecord();
    rec.lifecycleState = 'ROLLED_BACK';
    rec.stateHistory.push({
      state: 'ROLLED_BACK',
      timestampUtc: '2026-11-28T13:05:00Z',
      actor: 'Frank Duru',
    });
    rec.finalDisposition = 'ROLLED_BACK';
    rec.rollbackExecution = {
      rollbackMode: 'FULL_RELEASE',
      ownerAuthorized: true,
      authorizedBy: 'Frank Duru',
      executedAtUtc: '2026-11-28T13:05:00Z',
      postRollbackVerified: true,
      restoredPackageRootSha256: HASH_PREV,
      sourceCodeDisposition: 'NO_CODE_CHANGE_DEPLOYMENT_FAILURE',
      autoGitRevertTriggered: false,
      followUpPrUrl: null,
    };
    const resOk = verifyReleaseRecord(rec);
    assert.strictEqual(resOk.structuralValidity, 'PASS', JSON.stringify(resOk.errors));

    rec.rollbackExecution.autoGitRevertTriggered = true;
    const resAuto = verifyReleaseRecord(rec);
    assert.strictEqual(resAuto.structuralValidity, 'FAIL');
    assert.ok(resAuto.errors.some((e) => e.code === 'ERR_ROLLBACK_GOVERNANCE'));
  });

  await t.test('16. PROTECTED_INTERNAL record rejected in default public mode and accepted with allowProtected', () => {
    const rec = makeDraftRecord();
    rec.recordTier = 'PROTECTED_INTERNAL';
    const resDefault = verifyReleaseRecord(rec);
    assert.strictEqual(resDefault.structuralValidity, 'FAIL');
    assert.ok(resDefault.errors.some((e) => e.code === 'ERR_PROTECTED_RECORD_IN_PUBLIC_MODE'));

    const resAllowed = verifyReleaseRecord(rec, { allowProtected: true });
    assert.strictEqual(resAllowed.structuralValidity, 'PASS', JSON.stringify(resAllowed.errors));
  });

  await t.test('17. BPGA_FORMAL_EPPS_RELEASE missing mandatory bundleId fails', () => {
    const rec = makeAuthorizedRecord();
    rec.releaseScope = 'BPGA_FORMAL_EPPS_RELEASE';
    rec.governance.requiresFormalBpgaRag = true;
    rec.governance.bpgaRefs = {
      pragWorkflowRunUrl: 'https://github.com/BGA360/bridgenta-portfolio/actions/runs/999999999',
      errId: 'ERR-2026-001',
      ragId: 'RAG-2026-001',
      ragDecision: 'AUTHORIZED',
      bundleId: null,
    };
    const resMissing = verifyReleaseRecord(rec);
    assert.strictEqual(resMissing.structuralValidity, 'FAIL');
    assert.ok(resMissing.errors.some((e) => e.code === 'ERR_MISSING_BPGA_REFS' && e.field === 'governance.bpgaRefs.bundleId'));

    rec.governance.bpgaRefs.bundleId = 'BND-2026-001';
    const resPresent = verifyReleaseRecord(rec);
    assert.strictEqual(resPresent.structuralValidity, 'PASS', JSON.stringify(resPresent.errors));
  });

  await t.test('18. Unsupported BPGA certification claim on ORDINARY_ASTRO_WEBSITE fails', () => {
    const rec = makeAuthorizedRecord();
    rec.releaseScope = 'ORDINARY_ASTRO_WEBSITE';
    rec.governance.bpgaCertified = true;
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_UNSUPPORTED_CERTIFICATION'));
  });

  await t.test('19. Empty residualRisksAndLimitations fails for RELEASE_ACCEPTED_WITH_LIMITATIONS', () => {
    const rec = makeAcceptedRecord({ withLimitations: true });
    rec.residualRisksAndLimitations = [];
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_RESIDUAL_RISKS'));
  });

  await t.test('20. --git-dir verifies matching Git trees (VERIFIED) and detects mismatch (MISMATCH) using synthetic repo', () => {
    const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'bgde-rel-git-'));
    try {
      const gitEnv = {
        ...process.env,
        GIT_AUTHOR_NAME: 'Synthetic Test',
        GIT_AUTHOR_EMAIL: 'synthetic@example.invalid',
        GIT_COMMITTER_NAME: 'Synthetic Test',
        GIT_COMMITTER_EMAIL: 'synthetic@example.invalid',
      };
      const runGit = (args) =>
        execFileSync('git', ['-c', `safe.directory=${tmpRepo}`, ...args], {
          cwd: tmpRepo,
          env: gitEnv,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        }).trim();

      runGit(['init']);
      fs.writeFileSync(path.join(tmpRepo, 'index.txt'), 'v1\n', 'utf8');
      runGit(['add', 'index.txt']);
      runGit(['commit', '-m', 'feature commit']);
      const featSha = runGit(['rev-parse', 'HEAD']);
      const featTree = runGit(['rev-parse', `${featSha}^{tree}`]);

      // Empty commit produces a different commit SHA with the exact same tree SHA (modeling squash equivalence)
      runGit(['commit', '--allow-empty', '-m', 'squash commit with identical tree']);
      const mainSha = runGit(['rev-parse', 'HEAD']);
      const mainTree = runGit(['rev-parse', `${mainSha}^{tree}`]);
      assert.strictEqual(featTree, mainTree);

      const recMatch = makeAuthorizedRecord();
      recMatch.source.featureHeadSha = featSha;
      recMatch.source.mainSquashSha = mainSha;
      recMatch.source.featureTreeSha = featTree;
      recMatch.source.mainTreeSha = mainTree;
      recMatch.source.sourceTreeEquivalent = true;
      const resVerified = verifyReleaseRecord(recMatch, { gitDir: tmpRepo });
      assert.strictEqual(resVerified.structuralValidity, 'PASS', JSON.stringify(resVerified.errors));
      assert.strictEqual(resVerified.externalEvidence.gitTreeCheck, 'VERIFIED');

      // Now create a commit with a different tree and claim it matches the old tree
      fs.writeFileSync(path.join(tmpRepo, 'index.txt'), 'v2-diverged\n', 'utf8');
      runGit(['add', 'index.txt']);
      runGit(['commit', '-m', 'diverged tree commit']);
      const divergedSha = runGit(['rev-parse', 'HEAD']);

      const recMismatch = makeAuthorizedRecord();
      recMismatch.source.featureHeadSha = featSha;
      recMismatch.source.mainSquashSha = divergedSha;
      recMismatch.source.featureTreeSha = featTree;
      recMismatch.source.mainTreeSha = featTree; // Falsely claims unchanged tree
      recMismatch.source.sourceTreeEquivalent = true;
      const resMismatch = verifyReleaseRecord(recMismatch, { gitDir: tmpRepo });
      assert.strictEqual(resMismatch.structuralValidity, 'FAIL');
      assert.strictEqual(resMismatch.externalEvidence.gitTreeCheck, 'MISMATCH');
      assert.ok(resMismatch.errors.some((e) => e.code === 'ERR_GIT_TREE_MISMATCH'));
    } finally {
      fs.rmSync(tmpRepo, { recursive: true, force: true });
    }
  });

  await t.test('21. CLI exit-code behavior (0=PASS, 1=FAIL, 2=usage/parse error)', () => {
    const cliPath = path.join(workspaceRoot, 'tooling', 'verify_release_record.mjs');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bgde-rel-cli-'));
    try {
      const validFile = path.join(tmpDir, 'valid.json');
      const invalidFile = path.join(tmpDir, 'invalid.json');
      const malformedFile = path.join(tmpDir, 'malformed.json');

      fs.writeFileSync(validFile, JSON.stringify(makeDraftRecord(), null, 2), 'utf8');
      const badRec = makeAuthorizedRecord();
      badRec.ownerAuthorization = null;
      fs.writeFileSync(invalidFile, JSON.stringify(badRec, null, 2), 'utf8');
      fs.writeFileSync(malformedFile, '{not valid json', 'utf8');

      const r0 = spawnSync(process.execPath, [cliPath, validFile, '--json'], { encoding: 'utf8' });
      assert.strictEqual(r0.status, 0, r0.stderr);
      const parsedOut = JSON.parse(r0.stdout);
      assert.strictEqual(parsedOut.structuralValidity, 'PASS');
      assert.strictEqual(parsedOut.externalEvidence.ciEvidenceCheck, 'UNVERIFIED');

      const r1 = spawnSync(process.execPath, [cliPath, invalidFile, '--json'], { encoding: 'utf8' });
      assert.strictEqual(r1.status, 1);

      const r2Usage = spawnSync(process.execPath, [cliPath], { encoding: 'utf8' });
      assert.strictEqual(r2Usage.status, 2);

      const r2Parse = spawnSync(process.execPath, [cliPath, malformedFile], { encoding: 'utf8' });
      assert.strictEqual(r2Parse.status, 2);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  await t.test('22. Premature productionDeployment or postDeploymentVerification fails in DRAFT/AUTHORIZED states', () => {
    const recPrematureDeploy = makeAuthorizedRecord();
    recPrematureDeploy.productionDeployment = {
      transferMethod: 'OWNER_MANUAL_SFTP_CHROOTED',
      deployedAtUtc: '2026-11-28T12:40:00Z',
      postUploadSnapshotVerified: true,
      matchedFiles: 115,
      missingOrUnexpectedFiles: 0,
    };
    const resDeploy = verifyReleaseRecord(recPrematureDeploy);
    assert.strictEqual(resDeploy.structuralValidity, 'FAIL');
    assert.ok(resDeploy.errors.some((e) => e.code === 'ERR_PREMATURE_DEPLOYMENT_CLAIM'));

    const recPrematureVerify = makeDraftRecord();
    recPrematureVerify.postDeploymentVerification = {
      verificationScope: 'FOCUSED_T1',
      canonicalRedirectsVerified: true,
      privacyZeroStorageVerified: true,
      legalPagesVerified: true,
      consoleErrors: 0,
      verifiedAtUtc: '2026-11-28T12:50:00Z',
    };
    const resVerify = verifyReleaseRecord(recPrematureVerify);
    assert.strictEqual(resVerify.structuralValidity, 'FAIL');
    assert.ok(resVerify.errors.some((e) => e.code === 'ERR_PREMATURE_VERIFICATION_CLAIM'));
  });

  await t.test('23. Invalid REJECTED release disposition fails and valid REJECTED passes', () => {
    const rec = makeDraftRecord();
    rec.lifecycleState = 'REJECTED';
    rec.stateHistory.push({
      state: 'REJECTED',
      timestampUtc: '2026-11-28T12:15:00Z',
      actor: 'Frank Duru',
    });
    rec.finalDisposition = 'RELEASE_ACCEPTED'; // Invalid mismatch
    const resBad = verifyReleaseRecord(rec);
    assert.strictEqual(resBad.structuralValidity, 'FAIL');
    assert.ok(resBad.errors.some((e) => e.code === 'ERR_FINAL_DISPOSITION'));

    rec.finalDisposition = 'REJECTED';
    const resGood = verifyReleaseRecord(rec);
    assert.strictEqual(resGood.structuralValidity, 'PASS', JSON.stringify(resGood.errors));
  });

  await t.test('24. Unknown properties rejected at top level, nested objects, and array items (FND-L1 parity)', () => {
    const recTop = makeDraftRecord();
    recTop.undocumentedExtraField = 'should-fail';
    const resTop = verifyReleaseRecord(recTop);
    assert.strictEqual(resTop.structuralValidity, 'FAIL');
    assert.ok(resTop.errors.some((e) => e.code === 'ERR_UNKNOWN_PROPERTY' && e.field === 'undocumentedExtraField'));

    const recNested = makeAuthorizedRecord();
    recNested.ownerAuthorization.extraBypassFlag = true;
    const resNested = verifyReleaseRecord(recNested);
    assert.strictEqual(resNested.structuralValidity, 'FAIL');
    assert.ok(resNested.errors.some((e) => e.code === 'ERR_UNKNOWN_PROPERTY' && e.field === 'ownerAuthorization.extraBypassFlag'));

    const recItem = makeDraftRecord();
    recItem.stateHistory[0].unexpectedKey = 123;
    const resItem = verifyReleaseRecord(recItem);
    assert.strictEqual(resItem.structuralValidity, 'FAIL');
    assert.ok(resItem.errors.some((e) => e.code === 'ERR_UNKNOWN_PROPERTY' && e.field === 'stateHistory[0].unexpectedKey'));
  });
});

// ============================================================================
// BGDE-OPS-002 — Synthetic v1.1 Retrospective Reconciliation & Chronology Suite
// (All records below are deterministic synthetic fixtures, not historical logs)
// ============================================================================

function makeSyntheticV11DeployedRecord(overrides = {}) {
  const base = Object.assign(makeAuthorizedRecord(), {
    schemaVersion: 'bgde-release-record/1.1',
    releaseId: 'BGDE-REL-2099-001',
    lifecycleState: 'DEPLOYED_PENDING_VERIFICATION',
    updatedAtUtc: '2026-11-29T07:20:00Z',
  });
  base.stateHistory = [
    { state: 'DRAFT', timestampUtc: '2026-11-29T05:40:00Z', actor: 'Synthetic Release Bot' },
    { state: 'VALIDATED', timestampUtc: '2026-11-29T05:45:00Z', actor: 'Synthetic Release Bot' },
    { state: 'STAGING_ACCEPTED', timestampUtc: '2026-11-29T06:20:00Z', actor: 'Frank Duru' },
    {
      state: 'AUTHORIZED',
      timestampUtc: '2026-11-29T07:20:00Z',
      actor: 'Frank Duru',
      isRetrospectiveRecord: true,
      note: 'Synthetic retrospective AUTHORIZED entry.',
    },
    {
      state: 'DEPLOYED_PENDING_VERIFICATION',
      timestampUtc: '2026-11-29T07:20:00Z',
      actor: 'Frank Duru',
      isRetrospectiveRecord: true,
      note: 'Synthetic retrospective DEPLOYED_PENDING_VERIFICATION entry.',
    },
  ];
  base.ownerAuthorization = {
    decision: 'AUTHORIZED_WITH_OBSERVATIONS',
    authorizedBy: 'Frank Duru',
    authorizedAtUtc: null,
    authorizationTimeEvidence: {
      precision: 'APPROXIMATE_INFERRED_WINDOW',
      exactUtc: null,
      windowStartUtc: '2026-11-29T06:40:00Z',
      windowEndUtc: '2026-11-29T07:04:00Z',
      startBasis: { sourceKind: 'PRIOR_RECORD_UTC', reference: 'Synthetic P2 backup check completion.' },
      endBasis: { sourceKind: 'LOCAL_SNAPSHOT_FILE_WRITTEN', reference: 'Synthetic post-deploy snapshot completion.' },
      recordCreatedUtc: '2026-11-29T07:20:00Z',
      reconciliationRecordedUtc: '2026-11-29T07:20:00Z',
    },
    approvedPackageRootSha256: base.productionArtifact.packageRootSha256,
    dnsSslEmailChangesAuthorized: false,
    satisfiesFormalBpgaRag: false,
    conditions: ['Live rollback untested (synthetic fixture).'],
  };
  base.productionDeployment = {
    transferMethod: 'OWNER_MANUAL_SFTP_CHROOTED',
    deployedAtUtc: null,
    deploymentTimeEvidence: {
      precision: 'APPROXIMATE_INFERRED_WINDOW',
      exactUtc: null,
      windowStartUtc: '2026-11-29T06:39:00Z',
      windowEndUtc: '2026-11-29T07:04:00Z',
      startBasis: { sourceKind: 'LOCAL_SNAPSHOT_FILE_WRITTEN', reference: 'Synthetic pre-deploy snapshot baseline match.' },
      endBasis: { sourceKind: 'LOCAL_SNAPSHOT_FILE_WRITTEN', reference: 'Synthetic post-deploy snapshot artifact match.' },
      recordCreatedUtc: '2026-11-29T07:20:00Z',
      reconciliationRecordedUtc: '2026-11-29T07:20:00Z',
    },
    postUploadSnapshotVerified: true,
    matchedFiles: 115,
    missingOrUnexpectedFiles: 0,
  };
  base.reconciliation = {
    reconciliationType: 'RETROSPECTIVE_CHECKPOINT_RECOVERY',
    omittedCheckpoint: 'P3A_OWNER_AUTHORIZATION_RECORD',
    reasonForOmission: 'Synthetic fixture: P3A authorization record was omitted before FileZilla upload.',
    reconciledBy: 'Frank Duru',
    reconciledAtUtc: '2026-11-29T07:20:00Z',
    chronologyClaim: {
      claimedClassification: 'ATTESTED_PRECEDENCE',
      ownerAttestedPrecedence: true,
      attestedBy: 'Frank Duru',
      attestationBasis: 'Synthetic owner attestation that authorization preceded upload.',
    },
    authorizationEvidenceRef: 'Synthetic owner authorization confirmation bound to package-root digest.',
    preservedPriorRecordState: 'STAGING_ACCEPTED',
    bypassGuardAcknowledged: true,
  };
  base.residualRisksAndLimitations = [
    'Synthetic retrospective reconciliation: P3A authorization checkpoint was omitted; chronology is ATTESTED_PRECEDENCE.',
  ];
  return { ...base, ...overrides };
}

test('BGDE-OPS-002 Release Record v1.1 Retrospective Reconciliation & Chronology Suite', async (t) => {
  await t.test('25. Normal v1.1 release with valid exact event timestamps passes with PROVEN_PRECEDENCE', () => {
    const rec = Object.assign(makeAcceptedRecord(), {
      schemaVersion: 'bgde-release-record/1.1',
      releaseId: 'BGDE-REL-2099-002',
      reconciliation: null,
    });
    rec.ownerAuthorization.authorizedAtUtc = '2026-11-28T12:30:00Z';
    rec.productionDeployment.deployedAtUtc = '2026-11-28T12:40:00Z';
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'PASS', JSON.stringify(res.errors));
    assert.strictEqual(res.externalEvidence.chronology, 'PROVEN_PRECEDENCE');
  });

  await t.test('26. Valid retrospective reconciliation with owner-attested precedence passes with ATTESTED_PRECEDENCE', () => {
    const rec = makeSyntheticV11DeployedRecord();
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'PASS', JSON.stringify(res.errors));
    assert.strictEqual(res.externalEvidence.chronology, 'ATTESTED_PRECEDENCE');
    assert.ok(res.warnings.some((w) => w.includes('ATTESTED_PRECEDENCE')));
  });

  await t.test('27. Independently proven precedence with strict disjoint evidence windows (authEnd < deployStart) passes', () => {
    const rec = makeSyntheticV11DeployedRecord();
    rec.ownerAuthorization.authorizationTimeEvidence = {
      precision: 'STRICT_EVIDENCE_BOUNDARY',
      exactUtc: null,
      windowStartUtc: '2026-11-29T06:40:00Z',
      windowEndUtc: '2026-11-29T06:42:00Z',
      startBasis: { sourceKind: 'CI_RUN', reference: 'Synthetic CI completion timestamp.' },
      endBasis: { sourceKind: 'SERVER_LOG', reference: 'Synthetic authorization ledger log.' },
      recordCreatedUtc: '2026-11-29T07:20:00Z',
      reconciliationRecordedUtc: '2026-11-29T07:20:00Z',
    };
    rec.productionDeployment.deploymentTimeEvidence = {
      precision: 'STRICT_EVIDENCE_BOUNDARY',
      exactUtc: null,
      windowStartUtc: '2026-11-29T06:45:00Z',
      windowEndUtc: '2026-11-29T06:50:00Z',
      startBasis: { sourceKind: 'SERVER_LOG', reference: 'Synthetic SFTP session start.' },
      endBasis: { sourceKind: 'SERVER_LOG', reference: 'Synthetic SFTP session end.' },
      recordCreatedUtc: '2026-11-29T07:20:00Z',
      reconciliationRecordedUtc: '2026-11-29T07:20:00Z',
    };
    rec.reconciliation.chronologyClaim.claimedClassification = 'PROVEN_PRECEDENCE';
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'PASS', JSON.stringify(res.errors));
    assert.strictEqual(res.externalEvidence.chronology, 'PROVEN_PRECEDENCE');
  });

  await t.test('28. Overlapping windows without owner attestation fail closed as INDETERMINATE', () => {
    const rec = makeSyntheticV11DeployedRecord();
    rec.reconciliation.chronologyClaim.attestedBy = null;
    rec.reconciliation.chronologyClaim.attestationBasis = null;
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.strictEqual(res.externalEvidence.chronology, 'INDETERMINATE');
    assert.ok(res.errors.some((e) => e.code === 'ERR_CHRONOLOGY_INDETERMINATE'));
  });

  await t.test('29. Claiming PROVEN_PRECEDENCE on overlapping windows fails with ERR_CHRONOLOGY_OVERCLAIM', () => {
    const rec = makeSyntheticV11DeployedRecord();
    rec.reconciliation.chronologyClaim.claimedClassification = 'PROVEN_PRECEDENCE';
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_CHRONOLOGY_OVERCLAIM'));
  });

  await t.test('30. Contradictory independent chronology (authorization after deployment) fails closed even with owner attestation', () => {
    const rec = makeSyntheticV11DeployedRecord();
    rec.ownerAuthorization.authorizationTimeEvidence.windowStartUtc = '2026-11-29T07:10:00Z';
    rec.ownerAuthorization.authorizationTimeEvidence.windowEndUtc = '2026-11-29T07:15:00Z';
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.strictEqual(res.externalEvidence.chronology, 'CONTRADICTED');
    assert.ok(res.errors.some((e) => e.code === 'ERR_CHRONOLOGY_CONTRADICTED'));
  });

  await t.test('31. Exact authorization timestamp after deployment timestamp fails closed', () => {
    const rec = Object.assign(makeAcceptedRecord(), {
      schemaVersion: 'bgde-release-record/1.1',
      reconciliation: null,
    });
    rec.ownerAuthorization.authorizedAtUtc = '2026-11-28T12:45:00Z';
    rec.productionDeployment.deployedAtUtc = '2026-11-28T12:40:00Z';
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.strictEqual(res.externalEvidence.chronology, 'CONTRADICTED');
    assert.ok(res.errors.some((e) => e.code === 'ERR_CHRONOLOGY_CONTRADICTED'));
  });

  await t.test('32. Missing owner authorization evidence fails closed', () => {
    const rec = makeSyntheticV11DeployedRecord();
    rec.ownerAuthorization = null;
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_MISSING_OWNER_AUTH'));
  });

  await t.test('33. Missing or empty endpoint evidence references fail closed', () => {
    const rec = makeSyntheticV11DeployedRecord();
    rec.productionDeployment.deploymentTimeEvidence.endBasis.reference = '   ';
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_MISSING_BOUNDARY_BASIS'));
  });

  await t.test('34. Snapshot timestamp misrepresented as exact SFTP completion time fails closed', () => {
    const rec = makeSyntheticV11DeployedRecord();
    rec.productionDeployment.deployedAtUtc = '2026-11-29T07:04:00Z';
    rec.productionDeployment.deploymentTimeEvidence = {
      precision: 'EXACT_INDEPENDENT_OBSERVATION',
      exactUtc: '2026-11-29T07:04:00Z',
      windowStartUtc: null,
      windowEndUtc: null,
      startBasis: { sourceKind: 'LOCAL_SNAPSHOT_FILE_WRITTEN', reference: 'Synthetic snapshot file timestamp.' },
      endBasis: null,
      recordCreatedUtc: '2026-11-29T07:20:00Z',
      reconciliationRecordedUtc: '2026-11-29T07:20:00Z',
    };
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_SNAPSHOT_AS_UPLOAD_TIME'));
  });

  await t.test('35. Snapshot-derived authorization boundary misrepresented as STRICT_EVIDENCE_BOUNDARY fails closed', () => {
    const rec = makeSyntheticV11DeployedRecord();
    rec.ownerAuthorization.authorizationTimeEvidence.precision = 'STRICT_EVIDENCE_BOUNDARY';
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_CONSERVATIVE_SNAPSHOT_BOUNDARY'));
  });

  await t.test('36. Inconsistent record-creation and reconciliation timestamps fail closed', () => {
    const rec = makeSyntheticV11DeployedRecord();
    rec.ownerAuthorization.authorizationTimeEvidence.recordCreatedUtc = '2026-11-29T07:25:00Z';
    rec.ownerAuthorization.authorizationTimeEvidence.reconciliationRecordedUtc = '2026-11-29T07:20:00Z';
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_RECONCILIATION_TIME_CONSISTENCY'));
  });

  await t.test('37. Retrospective AUTHORIZED lifecycle entry falsely marked contemporaneous fails closed', () => {
    const rec = makeSyntheticV11DeployedRecord();
    const authEntry = rec.stateHistory.find((e) => e.state === 'AUTHORIZED');
    authEntry.isRetrospectiveRecord = false;
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_RETROSPECTIVE_MISLABELING'));
  });

  await t.test('38. Retrospectively reconciled release cannot receive clean RELEASE_ACCEPTED (only RELEASE_ACCEPTED_WITH_LIMITATIONS)', () => {
    const rec = makeSyntheticV11DeployedRecord();
    rec.lifecycleState = 'RELEASE_ACCEPTED';
    rec.stateHistory.push({
      state: 'RELEASE_ACCEPTED',
      timestampUtc: '2026-11-29T07:30:00Z',
      actor: 'Frank Duru',
    });
    rec.postDeploymentVerification = {
      verificationScope: 'FOCUSED_T1',
      canonicalRedirectsVerified: true,
      privacyZeroStorageVerified: true,
      legalPagesVerified: true,
      consoleErrors: 0,
      verifiedAtUtc: '2026-11-29T07:28:00Z',
    };
    rec.finalDisposition = 'RELEASE_ACCEPTED';
    const resClean = verifyReleaseRecord(rec);
    assert.strictEqual(resClean.structuralValidity, 'FAIL');
    assert.ok(resClean.errors.some((e) => e.code === 'ERR_RECONCILED_CLEAN_ACCEPTANCE_FORBIDDEN'));

    rec.lifecycleState = 'RELEASE_ACCEPTED_WITH_LIMITATIONS';
    rec.stateHistory[rec.stateHistory.length - 1].state = 'RELEASE_ACCEPTED_WITH_LIMITATIONS';
    rec.finalDisposition = 'RELEASE_ACCEPTED_WITH_LIMITATIONS';
    const resLim = verifyReleaseRecord(rec);
    assert.strictEqual(resLim.structuralValidity, 'PASS', JSON.stringify(resLim.errors));
  });

  await t.test('39. Public-safe disclosure violations inside v1.1 reconciliation/basis fields fail closed', () => {
    const rec = makeSyntheticV11DeployedRecord();
    rec.reconciliation.authorizationEvidenceRef = 'Stored at C:\\BridGenta-Backups\\private\\auth.txt';
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_PUBLIC_DISCLOSURE'));
  });

  await t.test('40. Unsupported schema version and v1.1 fields inside v1.0 record both fail closed', () => {
    const recBadVer = Object.assign(makeDraftRecord(), { schemaVersion: 'bgde-release-record/2.0' });
    const resVer = verifyReleaseRecord(recBadVer);
    assert.strictEqual(resVer.structuralValidity, 'FAIL');
    assert.ok(resVer.errors.some((e) => e.code === 'ERR_SCHEMA_VERSION'));

    const recV10WithV11Field = makeDraftRecord();
    recV10WithV11Field.reconciliation = null;
    const resMix = verifyReleaseRecord(recV10WithV11Field);
    assert.strictEqual(resMix.structuralValidity, 'FAIL');
    assert.ok(resMix.errors.some((e) => e.code === 'ERR_UNKNOWN_PROPERTY'));
  });

  await t.test('41. F5 — Prospective pre-upload gate requires --git-dir + --manifest + AUTHORIZED + matching commit and rejects reconciliation', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bgde-preupload-'));
    try {
      // Create a tiny deterministic synthetic Git repository (using safe.directory + env identity like Test 20)
      const gitEnv = {
        ...process.env,
        GIT_AUTHOR_NAME: 'Synthetic Tester',
        GIT_AUTHOR_EMAIL: 'synthetic@example.invalid',
        GIT_COMMITTER_NAME: 'Synthetic Tester',
        GIT_COMMITTER_EMAIL: 'synthetic@example.invalid',
      };
      const runGit = (args) =>
        execFileSync('git', ['-c', `safe.directory=${tmpDir}`, ...args], {
          cwd: tmpDir,
          env: gitEnv,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        }).trim();
      runGit(['init']);
      fs.writeFileSync(path.join(tmpDir, 'index.html'), '<h1>Synthetic</h1>', 'utf8');
      runGit(['add', 'index.html']);
      runGit(['commit', '-m', 'synthetic commit']);
      const commitSha = runGit(['rev-parse', 'HEAD']);
      const treeSha = runGit(['rev-parse', 'HEAD^{tree}']);

      const fakeManifestObj = {
        source: { currentCommit: commitSha },
        packageSummary: { packageRootSha256: 'c'.repeat(64) },
      };
      const manifestPath = path.join(tmpDir, 'production-artifact-manifest.json');
      const rawManifest = JSON.stringify(fakeManifestObj, null, 2);
      fs.writeFileSync(manifestPath, rawManifest, 'utf8');
      const actualManifestSha = crypto.createHash('sha256').update(rawManifest).digest('hex');

      const validAuth = Object.assign(makeAuthorizedRecord(), { schemaVersion: 'bgde-release-record/1.1', reconciliation: null });
      validAuth.source.featureHeadSha = commitSha;
      validAuth.source.mainSquashSha = commitSha;
      validAuth.source.featureTreeSha = treeSha;
      validAuth.source.mainTreeSha = treeSha;
      validAuth.source.sourceTreeEquivalent = true;
      validAuth.governance.reviewSignOff.approvedCommitSha = commitSha;
      validAuth.productionArtifact.manifestSha256 = actualManifestSha;
      validAuth.productionArtifact.packageRootSha256 = 'c'.repeat(64);
      validAuth.ownerAuthorization.approvedPackageRootSha256 = 'c'.repeat(64);

      // (a) Valid contemporaneous AUTHORIZED release with matching --manifest and --git-dir PASSES
      const resPass = verifyReleaseRecord(validAuth, { manifestPath, gitDir: tmpDir, requirePreUploadGate: true });
      assert.strictEqual(resPass.structuralValidity, 'PASS', JSON.stringify(resPass.errors));
      assert.strictEqual(resPass.externalEvidence.manifestCheck, 'VERIFIED');
      assert.strictEqual(resPass.externalEvidence.gitTreeCheck, 'VERIFIED');

      // (b) Missing --git-dir FAILS closed
      const resNoGit = verifyReleaseRecord(validAuth, { manifestPath, requirePreUploadGate: true });
      assert.strictEqual(resNoGit.structuralValidity, 'FAIL');
      assert.ok(resNoGit.errors.some((e) => e.code === 'ERR_PRE_UPLOAD_GATE' && e.field === 'source'));

      // (c) Mismatched Git tree FAILS closed
      const badTree = structuredClone(validAuth);
      badTree.source.mainTreeSha = 'd'.repeat(40);
      badTree.source.featureTreeSha = 'd'.repeat(40);
      const resBadTree = verifyReleaseRecord(badTree, { manifestPath, gitDir: tmpDir, requirePreUploadGate: true });
      assert.strictEqual(resBadTree.structuralValidity, 'FAIL');
      assert.ok(resBadTree.errors.some((e) => e.code === 'ERR_PRE_UPLOAD_GATE' || e.code === 'ERR_GIT_TREE_MISMATCH'));

      // (d) Retrospective reconciliation MUST NOT satisfy prospective pre-upload gate
      const recRetro = makeSyntheticV11DeployedRecord();
      const resRetro = verifyReleaseRecord(recRetro, { manifestPath, gitDir: tmpDir, requirePreUploadGate: true });
      assert.strictEqual(resRetro.structuralValidity, 'FAIL');
      assert.ok(resRetro.errors.some((e) => e.code === 'ERR_PRE_UPLOAD_GATE'));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  await t.test('42. F1 — Reconciled exact timestamps with missing timestampEvidence fail closed; valid evidence passes', () => {
    const recMissing = makeSyntheticV11DeployedRecord();
    recMissing.ownerAuthorization.authorizedAtUtc = '2026-11-29T06:41:00Z';
    recMissing.ownerAuthorization.authorizationTimeEvidence = null;
    recMissing.productionDeployment.deployedAtUtc = '2026-11-29T06:42:00Z';
    recMissing.productionDeployment.deploymentTimeEvidence = null;
    recMissing.reconciliation.chronologyClaim.claimedClassification = 'PROVEN_PRECEDENCE';
    const resMissing = verifyReleaseRecord(recMissing);
    assert.strictEqual(resMissing.structuralValidity, 'FAIL');
    assert.ok(resMissing.errors.some((e) => e.code === 'ERR_TIMESTAMP_EVIDENCE' && e.field === 'ownerAuthorization.authorizationTimeEvidence'));
    assert.ok(resMissing.errors.some((e) => e.code === 'ERR_TIMESTAMP_EVIDENCE' && e.field === 'productionDeployment.deploymentTimeEvidence'));

    // With explicit valid provenance for exact timestamps, passes cleanly
    const recValid = makeSyntheticV11DeployedRecord();
    recValid.ownerAuthorization.authorizedAtUtc = '2026-11-29T06:41:00Z';
    recValid.ownerAuthorization.authorizationTimeEvidence = {
      precision: 'EXACT_INDEPENDENT_OBSERVATION',
      exactUtc: '2026-11-29T06:41:00Z',
      windowStartUtc: null,
      windowEndUtc: null,
      startBasis: { sourceKind: 'SERVER_LOG', reference: 'Synthetic approval audit log entry.' },
      endBasis: null,
      recordCreatedUtc: '2026-11-29T07:20:00Z',
      reconciliationRecordedUtc: '2026-11-29T07:20:00Z',
    };
    recValid.productionDeployment.deployedAtUtc = '2026-11-29T06:45:00Z';
    recValid.productionDeployment.deploymentTimeEvidence = {
      precision: 'EXACT_INDEPENDENT_OBSERVATION',
      exactUtc: '2026-11-29T06:45:00Z',
      windowStartUtc: null,
      windowEndUtc: null,
      startBasis: { sourceKind: 'SERVER_LOG', reference: 'Synthetic SFTP completion log entry.' },
      endBasis: null,
      recordCreatedUtc: '2026-11-29T07:20:00Z',
      reconciliationRecordedUtc: '2026-11-29T07:20:00Z',
    };
    recValid.reconciliation.chronologyClaim.claimedClassification = 'PROVEN_PRECEDENCE';
    const resValid = verifyReleaseRecord(recValid);
    assert.strictEqual(resValid.structuralValidity, 'PASS', JSON.stringify(resValid.errors));
    assert.strictEqual(resValid.externalEvidence.chronology, 'PROVEN_PRECEDENCE');
  });

  await t.test('43. F2 — Contradictory top-level exact timestamp paired with exactUtc=null or differing exactUtc fails closed', () => {
    // Authorization: non-null authorizedAtUtc with exactUtc: null
    const recAuthNull = makeSyntheticV11DeployedRecord();
    recAuthNull.ownerAuthorization.authorizedAtUtc = '2026-11-29T06:45:00Z';
    const resAuthNull = verifyReleaseRecord(recAuthNull);
    assert.strictEqual(resAuthNull.structuralValidity, 'FAIL');
    assert.ok(resAuthNull.errors.some((e) => e.code === 'ERR_TIMESTAMP_CONSISTENCY' && e.field === 'ownerAuthorization.authorizedAtUtc'));

    // Deployment: non-null deployedAtUtc with exactUtc: null
    const recDepNull = makeSyntheticV11DeployedRecord();
    recDepNull.productionDeployment.deployedAtUtc = '2026-11-29T06:50:00Z';
    const resDepNull = verifyReleaseRecord(recDepNull);
    assert.strictEqual(resDepNull.structuralValidity, 'FAIL');
    assert.ok(resDepNull.errors.some((e) => e.code === 'ERR_TIMESTAMP_CONSISTENCY' && e.field === 'productionDeployment.deployedAtUtc'));

    // Differing non-null top-level vs evidence exactUtc
    const recDiff = makeSyntheticV11DeployedRecord();
    recDiff.ownerAuthorization.authorizedAtUtc = '2026-11-29T06:41:00Z';
    recDiff.ownerAuthorization.authorizationTimeEvidence = {
      precision: 'EXACT_OWNER_ATTESTED',
      exactUtc: '2026-11-29T06:42:00Z',
      windowStartUtc: null,
      windowEndUtc: null,
      startBasis: { sourceKind: 'OWNER_ATTESTATION', reference: 'Synthetic owner note.' },
      endBasis: null,
      recordCreatedUtc: '2026-11-29T07:20:00Z',
      reconciliationRecordedUtc: '2026-11-29T07:20:00Z',
    };
    const resDiff = verifyReleaseRecord(recDiff);
    assert.strictEqual(resDiff.structuralValidity, 'FAIL');
    assert.ok(resDiff.errors.some((e) => e.code === 'ERR_TIMESTAMP_CONSISTENCY' && e.field === 'ownerAuthorization.authorizedAtUtc'));
  });

  await t.test('44. F3 — Adversarial snapshot-derived strict deployment window cannot yield PROVEN_PRECEDENCE', () => {
    const rec = makeSyntheticV11DeployedRecord();
    // Earlier authorization window (06:40..06:45) + later local snapshot download window (06:51..07:04)
    rec.ownerAuthorization.authorizationTimeEvidence = {
      precision: 'STRICT_EVIDENCE_BOUNDARY',
      exactUtc: null,
      windowStartUtc: '2026-11-29T06:40:00Z',
      windowEndUtc: '2026-11-29T06:45:00Z',
      startBasis: { sourceKind: 'CI_RUN', reference: 'Synthetic CI pass.' },
      endBasis: { sourceKind: 'SERVER_LOG', reference: 'Synthetic auth log.' },
      recordCreatedUtc: '2026-11-29T07:20:00Z',
      reconciliationRecordedUtc: '2026-11-29T07:20:00Z',
    };
    rec.productionDeployment.deploymentTimeEvidence = {
      precision: 'STRICT_EVIDENCE_BOUNDARY',
      exactUtc: null,
      windowStartUtc: '2026-11-29T06:51:00Z',
      windowEndUtc: '2026-11-29T07:04:00Z',
      startBasis: { sourceKind: 'LOCAL_SNAPSHOT_DIR_CREATED', reference: 'Synthetic post-deploy snapshot dir creation.' },
      endBasis: { sourceKind: 'LOCAL_SNAPSHOT_FILE_WRITTEN', reference: 'Synthetic post-deploy snapshot last write.' },
      recordCreatedUtc: '2026-11-29T07:20:00Z',
      reconciliationRecordedUtc: '2026-11-29T07:20:00Z',
    };
    rec.reconciliation.chronologyClaim.claimedClassification = 'PROVEN_PRECEDENCE';
    const res = verifyReleaseRecord(rec);
    assert.strictEqual(res.structuralValidity, 'FAIL');
    assert.ok(res.errors.some((e) => e.code === 'ERR_CONSERVATIVE_SNAPSHOT_BOUNDARY'));
    assert.notStrictEqual(res.externalEvidence.chronology, 'PROVEN_PRECEDENCE');
  });

  await t.test('45. F4 — Unsupported omittedCheckpoint and unlabeled retrospective DEPLOYED_PENDING_VERIFICATION fail closed', () => {
    const recBadCp = makeSyntheticV11DeployedRecord();
    recBadCp.reconciliation.omittedCheckpoint = 'P3A_CUSTOM_UNSUPPORTED';
    const resBadCp = verifyReleaseRecord(recBadCp);
    assert.strictEqual(resBadCp.structuralValidity, 'FAIL');
    assert.ok(resBadCp.errors.some((e) => e.code === 'ERR_RECONCILIATION' && e.field === 'reconciliation.omittedCheckpoint'));

    const recUnlabeledDeploy = makeSyntheticV11DeployedRecord();
    const depEntry = recUnlabeledDeploy.stateHistory.find((e) => e.state === 'DEPLOYED_PENDING_VERIFICATION');
    delete depEntry.isRetrospectiveRecord;
    const resUnlabeledDeploy = verifyReleaseRecord(recUnlabeledDeploy);
    assert.strictEqual(resUnlabeledDeploy.structuralValidity, 'FAIL');
    assert.ok(resUnlabeledDeploy.errors.some((e) => e.code === 'ERR_RETROSPECTIVE_MISLABELING'));
  });
});
