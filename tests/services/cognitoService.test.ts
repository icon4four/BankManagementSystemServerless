
import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

describe("Cognito Service", function () {
    let sandbox: sinon.SinonSandbox;
    let sendStub: sinon.SinonStub;
    let service: any;
    let commands: any;
    let clientConfig: any;

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        sendStub = sandbox.stub().resolves({
            UserSub: "cognito-user-123"
        });

        clientConfig = undefined;

        class FakeCognitoClient {
            constructor(config: any) {
                clientConfig = config;
            }

            send(command: any) {
                return sendStub(command);
            }
        }

        class FakeSignUpCommand {
            input: any;

            constructor(input: any) {
                this.input = input;
            }
        }

        class FakeAdminConfirmSignUpCommand {
            input: any;

            constructor(input: any) {
                this.input = input;
            }
        }

        class FakeAdminAddUserToGroupCommand {
            input: any;

            constructor(input: any) {
                this.input = input;
            }
        }

        commands = {
            SignUpCommand: FakeSignUpCommand,
            AdminConfirmSignUpCommand: FakeAdminConfirmSignUpCommand,
            AdminAddUserToGroupCommand: FakeAdminAddUserToGroupCommand
        };

        service = await esmock(
            "../../src/services/cognitoService.js",
            {
                "@aws-sdk/client-cognito-identity-provider": {
                    CognitoIdentityProviderClient: FakeCognitoClient,
                    ...commands
                }
            }
        );
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should initialize Cognito client", function () {
        expect(service.cognito).to.exist;
        expect(clientConfig).to.deep.equal({});
    });

    it("should register a Cognito user successfully", async function () {
        const result = await service.CognitoResult(
            "app-client-123",
            "john@example.com",
            "Password@123",
            "email"
        );

        expect(result).to.deep.equal({
            UserSub: "cognito-user-123"
        });

        const command = sendStub.firstCall.args[0];

        expect(command).to.be.instanceOf(commands.SignUpCommand);

        expect(command.input).to.deep.equal({
            ClientId: "app-client-123",
            Username: "john@example.com",
            Password: "Password@123",
            UserAttributes: [
                {
                    Name: "email",
                    Value: "john@example.com"
                }
            ]
        });
    });

    it("should confirm a Cognito user successfully", async function () {
        await service.confirmCognito(
            "user-pool-123",
            "john@example.com"
        );

        const command = sendStub.firstCall.args[0];

        expect(command).to.be.instanceOf(
            commands.AdminConfirmSignUpCommand
        );

        expect(command.input).to.deep.equal({
            UserPoolId: "user-pool-123",
            Username: "john@example.com"
        });
    });

    it("should add a Cognito user to the selected group", async function () {
        await service.Cognito_Group(
            "user-pool-123",
            "john@example.com",
            "ADMIN"
        );

        const command = sendStub.firstCall.args[0];

        expect(command).to.be.instanceOf(
            commands.AdminAddUserToGroupCommand
        );

        expect(command.input).to.deep.equal({
            UserPoolId: "user-pool-123",
            Username: "john@example.com",
            GroupName: "ADMIN"
        });
    });

    it("should propagate errors from CognitoResult", async function () {
        const error = new Error("Cognito signup failed");

        sendStub.rejects(error);

        try {
            await service.CognitoResult(
                "app-client-123",
                "john@example.com",
                "Password@123",
                "email"
            );

            expect.fail("Expected CognitoResult to reject");
        } catch (err) {
            expect(err).to.equal(error);
        }
    });

    it("should propagate errors from confirmCognito", async function () {
        const error = new Error("Cognito confirmation failed");

        sendStub.rejects(error);

        try {
            await service.confirmCognito(
                "user-pool-123",
                "john@example.com"
            );

            expect.fail("Expected confirmCognito to reject");
        } catch (err) {
            expect(err).to.equal(error);
        }
    });

    it("should propagate errors from Cognito_Group", async function () {
        const error = new Error("Cognito group assignment failed");

        sendStub.rejects(error);

        try {
            await service.Cognito_Group(
                "user-pool-123",
                "john@example.com",
                "ADMIN"
            );

            expect.fail("Expected Cognito_Group to reject");
        } catch (err) {
            expect(err).to.equal(error);
        }
    });
});
