import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.CUSTOMERS_TABLE = "customers";
process.env.COGNITO_APP_CLIENT_ID = "test-app-client-id";
process.env.USER_POOL_ID = "test-user-pool-id";

describe("Create Customer Lambda", function () {
    let sandbox: sinon.SinonSandbox;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
    });

    afterEach(function () {
        sandbox.restore();
    });

    const event = {
        body: JSON.stringify({
            firstName: "Asha",
            lastName: "Ravi",
            email: "asha@example.com",
            password: "encrypted-password",
            phone: "9876543210",
            dateOfBirth: "1995-01-01",
            address: "Test address",
            role: "CUSTOMER",
        }),
    } as any;

    it("should create a customer successfully", async function () {
        const IdList = sandbox.stub().resolves({
            Items: [{ customerId: 1000 }],
        });

        const Ids = sandbox.stub().resolves(1001);
        const decryptPassword = sandbox.stub().resolves("DecryptedPassword123!");
        const CognitoResult = sandbox.stub().resolves({
            UserSub: "cognito-sub-123",
        });
        const confirmCognito = sandbox.stub().resolves({});
        const Cognito_Group = sandbox.stub().resolves({});
        const PutOperation = sandbox.stub().resolves({});

        const { handler } = await esmock(
            "../../src/lambda/customers/createCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    IdList,
                    PutOperation,
                },
                "../../src/helpers/decryptEncryption.js": {
                    decryptPassword,
                },
                "../../src/utils/utils.js": {
                    Ids,
                },
                "../../src/services/cognitoService.js": {
                    CognitoResult,
                    confirmCognito,
                    Cognito_Group,
                },
            },
        );

        const result = await handler(event);

        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(201);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.message).to.equal("Customer registered successfully");
        expect(responseBody.data.customerId).to.equal(1001);
        expect(responseBody.data.cognitoSub).to.equal("cognito-sub-123");
        expect(responseBody.data.status).to.equal("ACTIVE");
        expect(responseBody.data.customer_archived).to.equal(false);

        expect(decryptPassword.calledOnceWith("encrypted-password")).to.equal(true);

        expect(IdList.calledOnceWith("customers", ["customerId"])).to.equal(true);

        expect(Ids.calledOnce).to.equal(true);
        expect(Ids.firstCall.args).to.deep.equal([
            [{ customerId: 1000 }],
            "customerId",
            999,
        ]);

        expect(
            CognitoResult.calledOnceWith(
                "test-app-client-id",
                "asha@example.com",
                "DecryptedPassword123!",
                "email",
            ),
        ).to.equal(true);

        expect(
            confirmCognito.calledOnceWith(
                "test-user-pool-id",
                "asha@example.com",
            ),
        ).to.equal(true);

        expect(
            Cognito_Group.calledOnceWith(
                "test-user-pool-id",
                "asha@example.com",
                "CUSTOMER",
            ),
        ).to.equal(true);

        expect(PutOperation.calledOnce).to.equal(true);

        const savedCustomer = PutOperation.firstCall.args[1];

        expect(savedCustomer).to.include({
            customerId: 1001,
            cognitoSub: "cognito-sub-123",
            firstName: "Asha",
            lastName: "Ravi",
            email: "asha@example.com",
            phone: "9876543210",
            dateOfBirth: "1995-01-01",
            address: "Test address",
            role: "CUSTOMER",
            status: "ACTIVE",
            customer_archived: false,
        });

        expect(savedCustomer.createdAt).to.be.a("string");
        expect(savedCustomer.updatedAt).to.equal(savedCustomer.createdAt);

        expect(PutOperation.firstCall.args[0]).to.equal("customers");
        expect(PutOperation.firstCall.args[2]).to.equal("customerId");
    });

    it("should return 500 when password decryption fails", async function () {
        const decryptPassword = sandbox
            .stub()
            .rejects(new Error("Password decryption failed"));

        const IdList = sandbox.stub();
        const Ids = sandbox.stub();
        const CognitoResult = sandbox.stub();
        const confirmCognito = sandbox.stub();
        const Cognito_Group = sandbox.stub();
        const PutOperation = sandbox.stub();

        const { handler } = await esmock(
            "../../src/lambda/customers/createCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    IdList,
                    PutOperation,
                },
                "../../src/helpers/decryptEncryption.js": {
                    decryptPassword,
                },
                "../../src/utils/utils.js": {
                    Ids,
                },
                "../../src/services/cognitoService.js": {
                    CognitoResult,
                    confirmCognito,
                    Cognito_Group,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Password decryption failed");

        expect(IdList.called).to.equal(false);
        expect(CognitoResult.called).to.equal(false);
        expect(PutOperation.called).to.equal(false);
    });

    it("should return 500 when Cognito user creation fails", async function () {
        const IdList = sandbox.stub().resolves({ Items: [] });
        const Ids = sandbox.stub().resolves(1000);
        const decryptPassword = sandbox.stub().resolves("DecryptedPassword123!");
        const CognitoResult = sandbox
            .stub()
            .rejects(new Error("Cognito sign-up failed"));
        const confirmCognito = sandbox.stub();
        const Cognito_Group = sandbox.stub();
        const PutOperation = sandbox.stub();

        const { handler } = await esmock(
            "../../src/lambda/customers/createCustomer.js",
            {
                "../../src/services/dynamodbService.js": {
                    IdList,
                    PutOperation,
                },
                "../../src/helpers/decryptEncryption.js": {
                    decryptPassword,
                },
                "../../src/utils/utils.js": {
                    Ids,
                },
                "../../src/services/cognitoService.js": {
                    CognitoResult,
                    confirmCognito,
                    Cognito_Group,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Cognito sign-up failed");

        expect(confirmCognito.called).to.equal(false);
        expect(Cognito_Group.called).to.equal(false);
        expect(PutOperation.called).to.equal(false);
    });
});