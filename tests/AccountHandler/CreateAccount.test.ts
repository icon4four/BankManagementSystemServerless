import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.ACCOUNTS_TABLE = "accounts";

describe("Create Account Lambda", function () {
    let sandbox: sinon.SinonSandbox;
    let IdListStub: sinon.SinonStub;
    let PutOperationStub: sinon.SinonStub;
    let IdsStub: sinon.SinonStub;
    let prefixIdsStub: sinon.SinonStub;
    let handler: (event: any) => Promise<any>;

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        IdListStub = sandbox.stub();
        PutOperationStub = sandbox.stub();
        IdsStub = sandbox.stub();
        prefixIdsStub = sandbox.stub();

        const module = await esmock("../../src/lambda/accounts/createAccount.js", {
            "../../src/services/dynamodbService.js": {
                IdList: IdListStub,
                PutOperation: PutOperationStub
            },
            "../../src/utils/IndexUtils.js": {
                Ids: IdsStub,
                prefixIds: prefixIdsStub
            }
        });

        handler = module.handler;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should create an account successfully", async function () {
        IdListStub.resolves({ Items: [] });
        IdsStub.resolves(10000);
        prefixIdsStub.resolves("SB100000001");
        PutOperationStub.resolves(undefined);

        const event = {
            body: JSON.stringify({
                customerId: 1001,
                accountType: "SAVINGS",
                balance: 5000,
                branch: "Main Branch"
            })
        };

        const result = await handler(event as any);
        const body = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(body.success).to.equal(true);
        expect(body.message).to.equal("Account created successfully");
        expect(body.data.accountId).to.equal(10000);
        expect(body.data.customerId).to.equal(1001);
        expect(body.data.accountNumber).to.equal("SB100000001");
        expect(body.data.accountType).to.equal("SAVINGS");
        expect(body.data.balance).to.equal(5000);
        expect(body.data.branch).to.equal("Main Branch");
        expect(body.data.status).to.equal("ACTIVE");
        expect(body.data.account_archived).to.equal(false);
        expect(body.data.createdAt).to.be.a("string");
        expect(body.data.updatedAt).to.equal(body.data.createdAt);

        expect(IdListStub.calledOnceWith("accounts", ["accountId", "accountNumber"])).to.equal(true);
        expect(IdsStub.calledOnce).to.equal(true);
        expect(prefixIdsStub.calledOnce).to.equal(true);
        expect(PutOperationStub.calledOnce).to.equal(true);
        expect(PutOperationStub.firstCall.args[0]).to.equal("accounts");
        expect(PutOperationStub.firstCall.args[1]).to.deep.equal(body.data);
        expect(PutOperationStub.firstCall.args[2]).to.equal("accountId");
    });

    it("should return 500 when retrieving account IDs fails", async function () {
        IdListStub.rejects(new Error("DynamoDB error"));

        const event = {
            body: JSON.stringify({
                customerId: 1001,
                accountType: "SAVINGS",
                balance: 5000,
                branch: "Main Branch"
            })
        };

        const result = await handler(event as any);
        const body = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(body.success).to.equal(false);
        expect(body.message).to.equal("DynamoDB error");
        expect(PutOperationStub.called).to.equal(false);
    });

    it("should return 500 when saving the account fails", async function () {
        IdListStub.resolves({ Items: [] });
        IdsStub.resolves(10000);
        prefixIdsStub.resolves("SB100000001");
        PutOperationStub.rejects(new Error("Save failed"));

        const event = {
            body: JSON.stringify({
                customerId: 1001,
                accountType: "SAVINGS",
                balance: 5000,
                branch: "Main Branch"
            })
        };

        const result = await handler(event as any);
        const body = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(body.success).to.equal(false);
        expect(body.message).to.equal("Save failed");
    });

    it("should return 500 when the request body is invalid JSON", async function () {
        const event = {
            body: "{invalid-json"
        };

        const result = await handler(event as any);
        const body = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(body.success).to.equal(false);
    });
});