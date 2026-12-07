import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";
import {
    generateKeyPairSync,
    publicEncrypt,
    constants
} from "node:crypto";

describe("encryption Helper", function () {
    let sandbox: sinon.SinonSandbox;
    let sendStub: sinon.SinonStub;
    let decryptPassword: (encryptedPassword: string) => Promise<string>;
    let privateKey: string;
    let publicKey: string;

    class MockGetSecretValueCommand {
        input: unknown;
        constructor(input: unknown) {
            this.input = input;
        }
    }

    class MockSecretsManagerClient {
        send = sendStub;
        constructor(_options: unknown) {}
    }

    const loadModule = async () => {
        const module = await esmock("../../src/helpers/decryptEncryption.js", {
            "@aws-sdk/client-secrets-manager": {
                SecretsManagerClient: MockSecretsManagerClient,
                GetSecretValueCommand: MockGetSecretValueCommand
            }
        });

        decryptPassword = module.decryptPassword;
    };

    beforeEach(async function () {
        sandbox = sinon.createSandbox();
        sendStub = sandbox.stub();

        process.env.AWS_REGION = "ap-southeast-2";
        process.env.RSA_PRIVATE_KEY_SECRET_ARN = "test-secret-arn";

        const keys = generateKeyPairSync("rsa", {
            modulusLength: 2048,
            publicKeyEncoding: {
                type: "spki",
                format: "pem"
            },
            privateKeyEncoding: {
                type: "pkcs8",
                format: "pem"
            }
        });

        privateKey = keys.privateKey;
        publicKey = keys.publicKey;

        await loadModule();
    });

    afterEach(function () {
        sandbox.restore();
    });

    const encrypt = (value: string): string =>
        publicEncrypt(
            {
                key: publicKey,
                padding: constants.RSA_PKCS1_OAEP_PADDING,
                oaepHash: "sha256"
            },
            Buffer.from(value, "utf8")
        ).toString("base64");

    it("should decrypt a password using the private key from Secrets Manager", async function () {
        sendStub.resolves({
            SecretString: JSON.stringify({
                privateKey: { value: privateKey }
            })
        });

        const result = await decryptPassword(encrypt("Password123!"));

        expect(result).to.equal("Password123!");
        expect(sendStub.calledOnce).to.equal(true);
    });

    it("should cache the private key after the first Secrets Manager request", async function () {
        sendStub.resolves({
            SecretString: JSON.stringify({
                privateKey: { value: privateKey }
            })
        });

        await decryptPassword(encrypt("FirstPassword123!"));
        await decryptPassword(encrypt("SecondPassword123!"));

        expect(sendStub.calledOnce).to.equal(true);
    });

    it("should reject when the secret has no SecretString", async function () {
        sendStub.resolves({});

        try {
            await decryptPassword(encrypt("Password123!"));
            expect.fail("Expected an error");
        } catch (error) {
            expect((error as Error).message).to.equal("RSA private key secret is empty.");
        }
    });

    it("should reject when the secret does not contain a private key", async function () {
        sendStub.resolves({
            SecretString: JSON.stringify({ privateKey: {} })
        });

        try {
            await decryptPassword(encrypt("Password123!"));
            expect.fail("Expected an error");
        } catch (error) {
            expect((error as Error).message)
                .to.equal("RSA private key is missing from the secret.");
        }
    });

    it("should reject when Secrets Manager returns invalid JSON", async function () {
        sendStub.resolves({ SecretString: "not-json" });

        try {
            await decryptPassword(encrypt("Password123!"));
            expect.fail("Expected an error");
        } catch (error) {
            expect(error).to.exist;
        }
    });

    it("should propagate a Secrets Manager request error", async function () {
        sendStub.rejects(new Error("Secrets Manager unavailable"));

        try {
            await decryptPassword(encrypt("Password123!"));
            expect.fail("Expected an error");
        } catch (error) {
            expect((error as Error).message)
                .to.equal("Secrets Manager unavailable");
        }
    });

    it("should reject an invalid encrypted password", async function () {
        sendStub.resolves({
            SecretString: JSON.stringify({
                privateKey: { value: privateKey }
            })
        });

        try {
            await decryptPassword("not-valid-base64-ciphertext");
            expect.fail("Expected an error");
        } catch (error) {
            expect(error).to.exist;
        }
    });
});