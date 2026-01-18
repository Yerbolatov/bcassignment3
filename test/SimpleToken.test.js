const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("SimpleToken Contract", function () {
  let SimpleToken;
  let token;
  let owner;
  let addr1;
  let addr2;
  let addrs;

  const TOKEN_NAME = "MyToken";
  const TOKEN_SYMBOL = "MTK";
  const TOKEN_DECIMALS = 18;
  const INITIAL_SUPPLY = ethers.parseUnits("1000000", TOKEN_DECIMALS);

  beforeEach(async function () {
    [owner, addr1, addr2, ...addrs] = await ethers.getSigners();

    SimpleToken = await ethers.getContractFactory("SimpleToken");
    token = await SimpleToken.deploy(
      TOKEN_NAME,
      TOKEN_SYMBOL,
      TOKEN_DECIMALS,
      INITIAL_SUPPLY
    );
  });

  describe("Deployment", function () {
    it("Should set the right token name", async function () {
      expect(await token.name()).to.equal(TOKEN_NAME);
    });

    it("Should set the right token symbol", async function () {
      expect(await token.symbol()).to.equal(TOKEN_SYMBOL);
    });

    it("Should set the right decimals", async function () {
      expect(await token.decimals()).to.equal(TOKEN_DECIMALS);
    });

    it("Should assign the total supply to the owner", async function () {
      const ownerBalance = await token.balanceOf(owner.address);
      expect(await token.totalSupply()).to.equal(ownerBalance);
    });

    it("Should set the initial supply correctly", async function () {
      expect(await token.totalSupply()).to.equal(INITIAL_SUPPLY);
    });
  });

  describe("Basic Balance Checks", function () {
    it("Should return correct balance for owner", async function () {
      const balance = await token.balanceOf(owner.address);
      expect(balance).to.equal(INITIAL_SUPPLY);
    });

    it("Should return zero balance for new address", async function () {
      const balance = await token.balanceOf(addr1.address);
      expect(balance).to.equal(0);
    });

    it("Should return correct balance using getBalance function", async function () {
      const balance = await token.getBalance(owner.address);
      expect(balance).to.equal(INITIAL_SUPPLY);
    });

    it("Should return correct token info", async function () {
      const info = await token.getTokenInfo();
      expect(info[0]).to.equal(TOKEN_NAME);
      expect(info[1]).to.equal(TOKEN_SYMBOL);
      expect(info[2]).to.equal(TOKEN_DECIMALS);
      expect(info[3]).to.equal(INITIAL_SUPPLY);
    });
  });

  describe("Transfer Tests", function () {
    it("Should transfer tokens between accounts", async function () {
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);

      await token.transfer(addr1.address, transferAmount);

      const addr1Balance = await token.balanceOf(addr1.address);
      expect(addr1Balance).to.equal(transferAmount);

      const ownerBalance = await token.balanceOf(owner.address);
      expect(ownerBalance).to.equal(INITIAL_SUPPLY - transferAmount);
    });

    it("Should update balances after multiple transfers", async function () {
      const amount1 = ethers.parseUnits("50", TOKEN_DECIMALS);
      const amount2 = ethers.parseUnits("30", TOKEN_DECIMALS);

      await token.transfer(addr1.address, amount1);
      
      await token.transfer(addr2.address, amount2);

      const addr1Balance = await token.balanceOf(addr1.address);
      const addr2Balance = await token.balanceOf(addr2.address);
      const ownerBalance = await token.balanceOf(owner.address);

      expect(addr1Balance).to.equal(amount1);
      expect(addr2Balance).to.equal(amount2);
      expect(ownerBalance).to.equal(INITIAL_SUPPLY - amount1 - amount2);
    });

    it("Should allow subsequent transfers from recipient", async function () {
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      const secondTransferAmount = ethers.parseUnits("50", TOKEN_DECIMALS);

      await token.transfer(addr1.address, transferAmount);

      await token.connect(addr1).transfer(addr2.address, secondTransferAmount);

      const addr1Balance = await token.balanceOf(addr1.address);
      const addr2Balance = await token.balanceOf(addr2.address);

      expect(addr1Balance).to.equal(transferAmount - secondTransferAmount);
      expect(addr2Balance).to.equal(secondTransferAmount);
    });

    it("Should return true on successful transfer", async function () {
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      const result = await token.transfer.staticCall(addr1.address, transferAmount);
      expect(result).to.equal(true);
    });
  });

  describe("Failing Transfer Tests", function () {
    it("Should fail when sender doesn't have enough tokens", async function () {
      const initialOwnerBalance = await token.balanceOf(owner.address);
      const tooMuch = initialOwnerBalance + 1n;

      await expect(
        token.transfer(addr1.address, tooMuch)
      ).to.be.revertedWith("Insufficient balance");
    });

    it("Should fail when transferring to zero address", async function () {
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);

      await expect(
        token.transfer(ethers.ZeroAddress, transferAmount)
      ).to.be.revertedWith("Transfer to zero address");
    });

    it("Should fail when transferring zero amount", async function () {
      await expect(
        token.transfer(addr1.address, 0)
      ).to.be.revertedWith("Transfer amount must be greater than zero");
    });

    it("Should fail when addr1 tries to transfer tokens they don't have", async function () {
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);

      await expect(
        token.connect(addr1).transfer(addr2.address, transferAmount)
      ).to.be.revertedWith("Insufficient balance");
    });

    it("Should not change balances on failed transfer", async function () {
      const initialOwnerBalance = await token.balanceOf(owner.address);
      const initialAddr1Balance = await token.balanceOf(addr1.address);

      try {
        await token.transfer(ethers.ZeroAddress, ethers.parseUnits("100", TOKEN_DECIMALS));
      } catch (error) {
      }

      expect(await token.balanceOf(owner.address)).to.equal(initialOwnerBalance);
      expect(await token.balanceOf(addr1.address)).to.equal(initialAddr1Balance);
    });
  });

  describe("Edge Case: Transferring to Yourself", function () {
    it("Should allow transferring to yourself", async function () {
      const initialBalance = await token.balanceOf(owner.address);
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);

      await token.transfer(owner.address, transferAmount);

      const finalBalance = await token.balanceOf(owner.address);
      expect(finalBalance).to.equal(initialBalance);
    });

    it("Should emit Transfer event when transferring to yourself", async function () {
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);

      await expect(token.transfer(owner.address, transferAmount))
        .to.emit(token, "Transfer")
        .withArgs(owner.address, owner.address, transferAmount);
    });

    it("Should not affect total supply when transferring to yourself", async function () {
      const initialSupply = await token.totalSupply();
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);

      await token.transfer(owner.address, transferAmount);

      expect(await token.totalSupply()).to.equal(initialSupply);
    });
  });

  describe("Gas Estimation Tests", function () {
    it("Should estimate gas for transfer", async function () {
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      
      const gasEstimate = await token.transfer.estimateGas(
        addr1.address,
        transferAmount
      );

      expect(gasEstimate).to.be.gt(0);
      expect(gasEstimate).to.be.lt(100000n); // Reasonable upper limit
    });

    it("Should track actual gas used for transfer", async function () {
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      
      const tx = await token.transfer(addr1.address, transferAmount);
      const receipt = await tx.wait();

      expect(receipt.gasUsed).to.be.gt(0);
      console.log(`      Gas used for transfer: ${receipt.gasUsed.toString()}`);
    });

    it("Should estimate gas for mint", async function () {
      const mintAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      
      const gasEstimate = await token.mint.estimateGas(
        addr1.address,
        mintAmount
      );

      expect(gasEstimate).to.be.gt(0);
      expect(gasEstimate).to.be.lt(100000n);
    });

    it("Should estimate gas for burn", async function () {
      const burnAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      
      const gasEstimate = await token.burn.estimateGas(burnAmount);

      expect(gasEstimate).to.be.gt(0);
      expect(gasEstimate).to.be.lt(100000n);
    });

    it("Should compare gas costs for different operations", async function () {
      const amount = ethers.parseUnits("100", TOKEN_DECIMALS);

      const transferGas = await token.transfer.estimateGas(addr1.address, amount);
      const mintGas = await token.mint.estimateGas(addr1.address, amount);
      const burnGas = await token.burn.estimateGas(amount);

      console.log(`      Transfer gas: ${transferGas.toString()}`);
      console.log(`      Mint gas: ${mintGas.toString()}`);
      console.log(`      Burn gas: ${burnGas.toString()}`);

      expect(transferGas).to.be.gt(0);
      expect(mintGas).to.be.gt(0);
      expect(burnGas).to.be.gt(0);
    });
  });

  describe("Event Emission Tests", function () {
    it("Should emit Transfer event on transfer", async function () {
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);

      await expect(token.transfer(addr1.address, transferAmount))
        .to.emit(token, "Transfer")
        .withArgs(owner.address, addr1.address, transferAmount);
    });

    it("Should emit Mint and Transfer events on mint", async function () {
      const mintAmount = ethers.parseUnits("100", TOKEN_DECIMALS);

      const tx = token.mint(addr1.address, mintAmount);

      await expect(tx)
        .to.emit(token, "Mint")
        .withArgs(addr1.address, mintAmount);

      await expect(tx)
        .to.emit(token, "Transfer")
        .withArgs(ethers.ZeroAddress, addr1.address, mintAmount);
    });

    it("Should emit Burn and Transfer events on burn", async function () {
      const burnAmount = ethers.parseUnits("100", TOKEN_DECIMALS);

      const tx = token.burn(burnAmount);

      await expect(tx)
        .to.emit(token, "Burn")
        .withArgs(owner.address, burnAmount);

      await expect(tx)
        .to.emit(token, "Transfer")
        .withArgs(owner.address, ethers.ZeroAddress, burnAmount);
    });

    it("Should emit Transfer event on deployment (initial mint)", async function () {
      const newToken = await SimpleToken.deploy(
        TOKEN_NAME,
        TOKEN_SYMBOL,
        TOKEN_DECIMALS,
        INITIAL_SUPPLY
      );

      const deploymentReceipt = await newToken.deploymentTransaction().wait();
      
      const transferEvents = deploymentReceipt.logs.filter(
        log => log.fragment && log.fragment.name === "Transfer"
      );
      
      expect(transferEvents.length).to.be.gt(0);
    });

    it("Should emit multiple Transfer events for multiple transfers", async function () {
      const amount = ethers.parseUnits("50", TOKEN_DECIMALS);

      const tx1 = await token.transfer(addr1.address, amount);
      const tx2 = await token.transfer(addr2.address, amount);

      await expect(tx1).to.emit(token, "Transfer");
      await expect(tx2).to.emit(token, "Transfer");
    });
  });

  describe("Storage Verification", function () {
    it("Should correctly update balanceOf mapping on transfer", async function () {
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);

      const ownerBalanceBefore = await token.balanceOf(owner.address);
      const addr1BalanceBefore = await token.balanceOf(addr1.address);

      await token.transfer(addr1.address, transferAmount);

      const ownerBalanceAfter = await token.balanceOf(owner.address);
      const addr1BalanceAfter = await token.balanceOf(addr1.address);

      expect(ownerBalanceAfter).to.equal(ownerBalanceBefore - transferAmount);
      expect(addr1BalanceAfter).to.equal(addr1BalanceBefore + transferAmount);
    });

    it("Should correctly update totalSupply on mint", async function () {
      const mintAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      const totalSupplyBefore = await token.totalSupply();

      await token.mint(addr1.address, mintAmount);

      const totalSupplyAfter = await token.totalSupply();
      expect(totalSupplyAfter).to.equal(totalSupplyBefore + mintAmount);
    });

    it("Should correctly update totalSupply on burn", async function () {
      const burnAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      const totalSupplyBefore = await token.totalSupply();

      await token.burn(burnAmount);

      const totalSupplyAfter = await token.totalSupply();
      expect(totalSupplyAfter).to.equal(totalSupplyBefore - burnAmount);
    });

    it("Should maintain correct totalSupply after multiple operations", async function () {
      const transferAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      const mintAmount = ethers.parseUnits("50", TOKEN_DECIMALS);
      const burnAmount = ethers.parseUnits("30", TOKEN_DECIMALS);

      const initialSupply = await token.totalSupply();

      await token.transfer(addr1.address, transferAmount);
      expect(await token.totalSupply()).to.equal(initialSupply);

      await token.mint(addr1.address, mintAmount);
      expect(await token.totalSupply()).to.equal(initialSupply + mintAmount);

      await token.burn(burnAmount);
      expect(await token.totalSupply()).to.equal(initialSupply + mintAmount - burnAmount);
    });

    it("Should persist storage across multiple reads", async function () {
      const balance = await token.balanceOf(owner.address);
      const balance2 = await token.balanceOf(owner.address);
      
      expect(balance).to.equal(balance2);
    });

    it("Should correctly store and retrieve all state variables", async function () {
      expect(await token.name()).to.equal(TOKEN_NAME);
      expect(await token.symbol()).to.equal(TOKEN_SYMBOL);
      expect(await token.decimals()).to.equal(TOKEN_DECIMALS);
      expect(await token.totalSupply()).to.equal(INITIAL_SUPPLY);
      expect(await token.balanceOf(owner.address)).to.equal(INITIAL_SUPPLY);
    });
  });

  describe("Negative Tests - Reverts and Asserts", function () {
    describe("Transfer Reverts", function () {
      it("Should revert on insufficient balance", async function () {
        await expect(
          token.connect(addr1).transfer(addr2.address, ethers.parseUnits("1", TOKEN_DECIMALS))
        ).to.be.revertedWith("Insufficient balance");
      });

      it("Should revert on transfer to zero address", async function () {
        await expect(
          token.transfer(ethers.ZeroAddress, ethers.parseUnits("1", TOKEN_DECIMALS))
        ).to.be.revertedWith("Transfer to zero address");
      });

      it("Should revert on zero amount transfer", async function () {
        await expect(
          token.transfer(addr1.address, 0)
        ).to.be.revertedWith("Transfer amount must be greater than zero");
      });
    });

    describe("Mint Reverts", function () {
      it("Should revert on mint to zero address", async function () {
        await expect(
          token.mint(ethers.ZeroAddress, ethers.parseUnits("100", TOKEN_DECIMALS))
        ).to.be.revertedWith("Mint to zero address");
      });

      it("Should revert on mint zero amount", async function () {
        await expect(
          token.mint(addr1.address, 0)
        ).to.be.revertedWith("Mint amount must be greater than zero");
      });
    });

    describe("Burn Reverts", function () {
      it("Should revert on burn with insufficient balance", async function () {
        await expect(
          token.burn(INITIAL_SUPPLY + 1n)
        ).to.be.revertedWith("Insufficient balance to burn");
      });

      it("Should revert on burn zero amount", async function () {
        await expect(
          token.burn(0)
        ).to.be.revertedWith("Burn amount must be greater than zero");
      });

      it("Should revert when non-holder tries to burn", async function () {
        await expect(
          token.connect(addr1).burn(ethers.parseUnits("1", TOKEN_DECIMALS))
        ).to.be.revertedWith("Insufficient balance to burn");
      });
    });

    describe("Incorrect Parameters", function () {
      it("Should handle maximum uint256 value correctly", async function () {
        const maxUint256 = ethers.MaxUint256;
        
        await expect(
          token.transfer(addr1.address, maxUint256)
        ).to.be.revertedWith("Insufficient balance");
      });

      it("Should reject very large transfer amounts", async function () {
        const hugeAmount = ethers.parseUnits("999999999999", TOKEN_DECIMALS);
        
        await expect(
          token.transfer(addr1.address, hugeAmount)
        ).to.be.revertedWith("Insufficient balance");
      });

      it("Should handle edge case of transferring exact balance", async function () {
        const exactBalance = await token.balanceOf(owner.address);
        
        await token.transfer(addr1.address, exactBalance);
        
        expect(await token.balanceOf(owner.address)).to.equal(0);
        expect(await token.balanceOf(addr1.address)).to.equal(exactBalance);
      });
    });

    describe("State Integrity After Failed Operations", function () {
      it("Should not change state after failed transfer", async function () {
        const ownerBalanceBefore = await token.balanceOf(owner.address);
        const totalSupplyBefore = await token.totalSupply();

        try {
          await token.transfer(ethers.ZeroAddress, ethers.parseUnits("100", TOKEN_DECIMALS));
        } catch (error) {
        }

        expect(await token.balanceOf(owner.address)).to.equal(ownerBalanceBefore);
        expect(await token.totalSupply()).to.equal(totalSupplyBefore);
      });

      it("Should not change state after failed mint", async function () {
        const totalSupplyBefore = await token.totalSupply();

        try {
          await token.mint(ethers.ZeroAddress, ethers.parseUnits("100", TOKEN_DECIMALS));
        } catch (error) {
        }

        expect(await token.totalSupply()).to.equal(totalSupplyBefore);
      });

      it("Should not change state after failed burn", async function () {
        const ownerBalanceBefore = await token.balanceOf(owner.address);
        const totalSupplyBefore = await token.totalSupply();

        try {
          await token.burn(INITIAL_SUPPLY + 1n);
        } catch (error) {
        }

        expect(await token.balanceOf(owner.address)).to.equal(ownerBalanceBefore);
        expect(await token.totalSupply()).to.equal(totalSupplyBefore);
      });
    });
  });

  describe("Mint Function Tests", function () {
    it("Should mint tokens correctly", async function () {
      const mintAmount = ethers.parseUnits("500", TOKEN_DECIMALS);
      const initialBalance = await token.balanceOf(addr1.address);
      const initialSupply = await token.totalSupply();

      await token.mint(addr1.address, mintAmount);

      expect(await token.balanceOf(addr1.address)).to.equal(initialBalance + mintAmount);
      expect(await token.totalSupply()).to.equal(initialSupply + mintAmount);
    });

    it("Should return true on successful mint", async function () {
      const mintAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      const result = await token.mint.staticCall(addr1.address, mintAmount);
      expect(result).to.equal(true);
    });
  });

  describe("Burn Function Tests", function () {
    it("Should burn tokens correctly", async function () {
      const burnAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      const initialBalance = await token.balanceOf(owner.address);
      const initialSupply = await token.totalSupply();

      await token.burn(burnAmount);

      expect(await token.balanceOf(owner.address)).to.equal(initialBalance - burnAmount);
      expect(await token.totalSupply()).to.equal(initialSupply - burnAmount);
    });

    it("Should return true on successful burn", async function () {
      const burnAmount = ethers.parseUnits("100", TOKEN_DECIMALS);
      const result = await token.burn.staticCall(burnAmount);
      expect(result).to.equal(true);
    });
  });
});
