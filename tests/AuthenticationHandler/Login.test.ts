import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";
import { InitiateAuthCommand } from "@aws-sdk/client-cognito-identity-provider";

process.env.COGNITO_APP_CLIENT_ID = "test-app-client-id";

describe("Login Customer Lambda", function () {
    let sandbox: sinon.SinonSandbox;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
    });

    afterEach(function () {
        sandbox.restore();
    });

    const event = {
        body: JSON.stringify({
            email: "asha@example.com",
            password: "encrypted-password",
        }),
    } as any;

    it("should authenticate the customer successfully", async function () {
        const decryptPassword = sandbox.stub().resolves("DecryptedPassword123!");

        const send = sandbox.stub().resolves({
            AuthenticationResult: {
                AccessToken: "test-access-token",
                IdToken: "test-id-token",
                RefreshToken: "test-refresh-token",
                ExpiresIn: 3600,
                TokenType: "Bearer",
            },
        });

        const { handler } = await esmock(
            "../../src/lambda/login/loginCustomer.js",
            {
                "../../src/services/cognitoService.js": {
                    cognito: { send },
                },
                "../../src/helpers/decryptEncryption.js": {
                    decryptPassword,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.message).to.equal("Login successful");
        expect(responseBody.data).to.deep.equal({
            accessToken: "test-access-token",
            idToken: "test-id-token",
            refreshToken: "test-refresh-token",
            expiresIn: 3600,
            tokenType: "Bearer",
        });

        expect(decryptPassword.calledOnceWith("encrypted-password")).to.equal(true);
        expect(send.calledOnce).to.equal(true);

        const command = send.firstCall.args[0];

        expect(command).to.be.instanceOf(InitiateAuthCommand);
        expect(command.input).to.deep.equal({
            AuthFlow: "USER_PASSWORD_AUTH",
            ClientId: "test-app-client-id",
            AuthParameters: {
                USERNAME: "asha@example.com",
                PASSWORD: "DecryptedPassword123!",
            },
        });
    });

    it("should return 500 when password decryption fails", async function () {
        const decryptPassword = sandbox
            .stub()
            .rejects(new Error("Password decryption failed"));

        const send = sandbox.stub();

        const { handler } = await esmock(
            "../../src/lambda/login/loginCustomer.js",
            {
                "../../src/services/cognitoService.js": {
                    cognito: { send },
                },
                "../../src/helpers/decryptEncryption.js": {
                    decryptPassword,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Password decryption failed");

        expect(decryptPassword.calledOnceWith("encrypted-password")).to.equal(true);
        expect(send.called).to.equal(false);
    });

    it("should return 500 when Cognito authentication fails", async function () {
        const decryptPassword = sandbox.stub().resolves("DecryptedPassword123!");
        const send = sandbox
            .stub()
            .rejects(new Error("Cognito authentication failed"));

        const { handler } = await esmock(
            "../../src/lambda/login/loginCustomer.js",
            {
                "../../src/services/cognitoService.js": {
                    cognito: { send },
                },
                "../../src/helpers/decryptEncryption.js": {
                    decryptPassword,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Cognito authentication failed");

        expect(decryptPassword.calledOnceWith("encrypted-password")).to.equal(true);
        expect(send.calledOnce).to.equal(true);
    });

    it("should return 200 with undefined token fields when Cognito returns no authentication result", async function () {
        const decryptPassword = sandbox.stub().resolves("DecryptedPassword123!");
        const send = sandbox.stub().resolves({});

        const { handler } = await esmock(
            "../../src/lambda/login/loginCustomer.js",
            {
                "../../src/services/cognitoService.js": {
                    cognito: { send },
                },
                "../../src/helpers/decryptEncryption.js": {
                    decryptPassword,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.message).to.equal("Login successful");
        expect(responseBody.data).to.deep.equal({});
    });
});